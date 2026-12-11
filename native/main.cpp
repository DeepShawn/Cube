#include <QApplication>
#include <QCheckBox>
#include <QClipboard>
#include <QDateTime>
#include <QFutureWatcher>
#include <QFontDatabase>
#include <QTextLayout>
#include <QGridLayout>
#include <QDialog>
#include <QEventLoop>
#include <QFormLayout>
#include <QJsonArray>
#include <QJsonDocument>
#include <QLabel>
#include <QLineEdit>
#include <QPushButton>
#include <QScrollArea>
#include <QSettings>
#include <QSaveFile>
#include <QDir>
#include <QUuid>
#include <QTemporaryDir>
#include <limits>
#include <memory>
#include <mutex>
#include <QSignalBlocker>
#include <QTimer>
#include <QVariantAnimation>
#include <algorithm>
#include <stdexcept>
#include <QtConcurrent>
#include <QElapsedTimer>
#include "board.hpp"
#include "collection.hpp"
#include "engine.hpp"
#include "material-ui.hpp"
#include "score-file.hpp"
#include "core/MdDesign.h"
#include "core/MdTheme.h"
#include "core/MdTypeScale.h"
#include "widgets/MdCheckBox.h"
#include "widgets/MdSwitch.h"
#include "widgets/MdIconButton.h"
#include "widgets/MdInputNumber.h"
#include "widgets/MdLoadingIndicator.h"
#include "widgets/MdPlainTextEdit.h"
#include "widgets/MdStackedWidget.h"
#include "widgets/MdTabs.h"
#include "widgets/MdTab.h"

namespace {
QString formatTime(qint64 ms) {
    return QString("%1:%2.%3").arg(ms/60000).arg(ms/1000%60,2,10,QChar('0')).arg(ms%1000/10,2,10,QChar('0'));
}
QLabel* label(const QString &text) {auto *l=new QLabel(text);l->setWordWrap(true);l->setTextFormat(Qt::PlainText);return l;}
md::MdButton* button(QLayout *row,const QString &s,std::function<void()> fn, md::ButtonVariant variant=md::ButtonVariant::Outlined){
    auto *b=new md::MdButton(s); b->setVariant(variant); row->addWidget(b);QObject::connect(b,&QPushButton::clicked,b,std::move(fn));return b;
}
QHBoxLayout* line(QVBoxLayout* parent){auto *r=new QHBoxLayout; r->setSpacing(4);parent->addLayout(r);return r;}
Board* createBoard(Rules &rules){
    return new Board([&rules](const QString &state){return rules.call("tiles","picture",{state}).toList();},
        [&rules](const QString &state,const QVariantMap &dimensions){
            const auto json=QString::fromUtf8(QJsonDocument::fromVariant(dimensions).toJson(QJsonDocument::Compact));
            return rules.call("mirrorMesh","mirror",{state,dimensions.isEmpty()?QString():json}).toMap();
        },[&rules](const QString &id,const QString &state,const QString &move,const QString &pins){
            return rules.call("mechanism",id,{state,move,pins}).toMap();
        });
}
class PageScroll final : public md::MdScrollArea {
protected:
    bool viewportEvent(QEvent *event) override {
        const bool handled=QScrollArea::viewportEvent(event);
        if(event->type()==QEvent::Resize&&widget())widget()->setFixedWidth(viewport()->width());
        return handled;
    }
};
QVBoxLayout* tab(md::MdTabs* tabs, md::MdStackedWidget* pages, const QString &name){
    auto *sc=new PageScroll;sc->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff); sc->setWidgetResizable(true);sc->setFrameShape(QFrame::NoFrame);
    auto *body=new md::MdCard(md::MdCardVariant::Outlined);auto *layout=new QVBoxLayout(body);layout->setSizeConstraint(QLayout::SetNoConstraint);layout->setContentsMargins(8,8,8,8);layout->setAlignment(Qt::AlignTop);
    sc->setWidget(body);QScroller::grabGesture(sc->viewport(),QScroller::TouchGesture);pages->addWidget(sc);tabs->addTab(new md::MdTab(name));return layout;
}

class Replay final : public QWidget {
    Rules &rules;
    QString id;
    QStringList moves;
    QString first,current,last;
    int at=0;
    Board *board;
    QLabel *status;
    QPushButton *back,*forward,*play;
    QTimer timer;
    void refresh(const QVariantMap &motion={},bool redraw=true){
        if(redraw)board->showState(current,motion);
        status->setText(QString("第 %1 / %2 步　%3").arg(at).arg(moves.size()).arg(at<moves.size()?"下一步 "+moves[at]:"已到末步"));
        back->setEnabled(at>0); forward->setEnabled(at<moves.size());
        if(at>=moves.size())timer.stop();
        play->setText(timer.isActive()?"暂停":at==moves.size()?"重播":"播放");
    }
    void step(int direction){
        QString move;
        if(direction>0 && at<moves.size())move=moves[at++];
        else if(direction<0 && at>0)move=rules.call("inverse",id,{moves[--at]}).toString();
        if(move.isEmpty())return;
        current=rules.call("turn",id,{current,move}).toString();
        refresh(rules.call("motion",id,{move}).toMap());
    }
public:
    std::function<void(QString)> practice;
    explicit Replay(Rules &r):rules(r){
        auto *box=new QVBoxLayout(this);box->setContentsMargins(0,0,0,0);
        board=createBoard(rules);box->addWidget(board);status=label("");box->addWidget(status);
        auto *buttons=line(box);
        back=button(buttons,"上一步",[this]{timer.stop();step(-1);});
        play=button(buttons,"播放",[this]{
            bool restarted=false;
            if(timer.isActive())timer.stop();
            else if(!moves.isEmpty()){
                if(at==moves.size()){at=0;current=first;restarted=true;}
                timer.start();
            }
            refresh({},restarted);
        });
        forward=button(buttons,"下一步",[this]{timer.stop();step(1);});
        auto *extras=line(box);auto *speed=new ChoiceField("播放速度");speed->addItems({"慢速","标准","快速"});speed->setCurrentIndex(1);extras->addWidget(speed);
        button(extras,"从此步跟练",[this]{timer.stop();if(!current.isEmpty()&&practice)practice(current);});
        auto *jump=line(box);
        button(jump,"首步",[this]{timer.stop();at=0;current=first;refresh();});
        button(jump,"末步",[this]{timer.stop();at=moves.size();current=last;refresh();});
        button(jump,"复制公式",[this]{QApplication::clipboard()->setText(moves.join(' '));});
        timer.setInterval(850);
        connect(speed,&md::MdSelect::currentIndexChanged,this,[this](int i){timer.setInterval(i==0?1500:i==1?850:400);});
        connect(&timer,&QTimer::timeout,this,[this]{step(1);});
    }
    void reset(const QString &puzzle,const QVariantMap& def,const QString &state,const QStringList& seq,const QString& goal){
        timer.stop();id=puzzle;at=0;moves=seq;first=current=state;last=goal;
        board->configure(id,def);
        if(id=="clock")board->setPins("UL,DL");
        refresh();
    }
    void stop(){timer.stop();refresh({},false);}
};

struct Result { QStringList moves; QString error; };
// QJSEngine::setInterrupted is thread-safe. The lock also protects the
// lifetime of the worker-local engine across cancellation and re-entry.
struct Cancellation {
    std::mutex lock;
    Rules* active=nullptr;
    bool stopped=false;
    void cancel(){std::lock_guard guard(lock);stopped=true;if(active)active->interrupt();}
};
struct ActiveRules {
    std::shared_ptr<Cancellation> token;
    ActiveRules(std::shared_ptr<Cancellation> t,Rules &rules):token(std::move(t)) {
        std::lock_guard guard(token->lock);token->active=&rules;if(token->stopped)rules.interrupt();
    }
    ~ActiveRules(){std::lock_guard guard(token->lock);token->active=nullptr;}
};

class Window final : public QWidget {
    Rules rules;
    QString id,solved,state,a,b,traceA,traceB;
    QStringList baseTrace;
    bool traceKnown=false;
    QString currentTrace() const {
        if(!traceKnown)return {};
        return QString::fromUtf8(QJsonDocument(QJsonArray::fromStringList(baseTrace+history.mid(0,pos))).toJson(QJsonDocument::Compact));
    }
    QStringList faces,legal,history,mixed;
    QList<QString> trail;
    int pos=0,revision=0;
    QVariantMap def;
    QVariantList lessons;
    ChoiceField *catalog,*chapters,*colors,*targetChoice,*editFocus,*srMode,*budget;
    md::MdTabs *tabs;
    md::MdStackedWidget *pages;
    md::MdTextField *player;
    Board *playBoard,*editBoard;
    QLabel *playStatus,*caseText,*solveMessage,*clockText,*stats,*scrambleText;
    md::MdTable *scores;
    QGridLayout *turns;
    QHash<QString, QPushButton*> moveButtons;
    ChoiceField *turnLayer;
    QWidget *layerControls;
    QWidget *pinControls;
    QPushButton *calibrate;
    QList<QCheckBox*> pins;
    ChoiceField *wheel;
    QLabel *editHint,*playHint,*paintSample,*scoreDetail;
    Replay *lessonReplay,*answer;
    QFutureWatcher<Result> *worker;
    md::MdLoadingIndicator *solveProgress;
    std::shared_ptr<Cancellation> cancellation;
    QElapsedTimer stopwatch,virtualTime;
    QTimer clockTicker;
    bool ranked=false,inspecting=false;
    QCheckBox *inspection,*everyone;
    QString timePenalty="OK",timePlayer,virtualPlayer;
    QStringList rankedIds;
    QStringList builtinIds;
    QSettings db;
    QStringList timerMix;
    static QString key(QString raw){return raw.trimmed().isEmpty()?QStringLiteral("我"):raw.trimmed();}
    void status(const QVariantMap &motion={},bool redraw=true){
        if(redraw)playBoard->showState(state,motion);
        playStatus->setText(QString("%1 · %2 步").arg(state==solved?"已复原":ranked?"计时练习":"自由练习").arg(pos));
        if(id=="band222"||id=="sq1")for(auto i=moveButtons.cbegin();i!=moveButtons.cend();++i)
            i.value()->setEnabled(rules.call("canTurn",id,{state,i.key()}).toBool());
    }
    void practice(QString start,bool timed=false,bool redraw=true){
        virtualTime.invalidate();ranked=timed;traceKnown=start==solved||timed;baseTrace=timed?mixed:QStringList{};state=start;trail={start};pos=0;history.clear();tabs->setCurrentIndex(0);status({},redraw);
    }
    QString clockPins() const {
        QStringList raised;for(auto *pin:pins)if(pin->isChecked())raised<<pin->text();
        return raised.join(',');
    }
    void showPins(const QString &raised){
        const auto values=raised.split(',');
        for(auto *pin:pins){const QSignalBlocker blocker(pin);pin->setChecked(values.contains(pin->text()));}
        playBoard->setPins(raised);
    }
    QVariantMap motionFor(const QString &move,QString &pinsAtStep){
        auto motion=rules.call("motion",id,{move}).toMap();
        if(id=="clock"){
            motion["pinsBefore"]=pinsAtStep;
            if(move=="y2")pinsAtStep=Rules::strings(rules.call("pins",id,{pinsAtStep})).join(',');
        }
        return motion;
    }
    void onTurn(const QString &m) {
        if(id=="clock"&&m.startsWith("pin:")){
            for(auto *pin:pins)if(pin->text()==m.mid(4)){pin->toggle();return;}
        }
        if(!legal.contains(m)&&id!="clock")return;
        QString next;
        try { next=rules.call("turn",id,{state,m}).toString(); }
        catch(const std::exception &e) { playStatus->setText(QString::fromUtf8(e.what()).section('\n',0,0));return; }
        if(ranked && !virtualTime.isValid()){virtualTime.start();virtualPlayer=key(player->text());}
        state=next;trail=trail.mid(0,pos+1);history=history.mid(0,pos);trail<<state;history<<m;++pos;
        if(ranked&&state==solved){record("virtual",virtualTime.elapsed(),mixed,"OK",virtualPlayer);ranked=false;virtualTime.invalidate();}
        auto nextPins=clockPins();status(motionFor(m,nextPins));
        if(id=="clock")showPins(nextPins);
    }
    void seek(int direction){
        const int next=pos+direction;
        if(next<0||next>=trail.size())return;
        const QString move=direction>0?history[pos]:rules.call("inverse",id,{history[next]}).toString();
        pos=next; state=trail[pos]; ranked=false; virtualTime.invalidate();
        auto nextPins=clockPins();status(motionFor(move,nextPins));
        if(id=="clock")showPins(nextPins);
    }
    void rebuildTurns() {
        moveButtons.clear();
        while(auto *item=turns->takeAt(0)){delete item->widget();delete item;}
        const bool many=legal.size()>40;
        layerControls->setVisible(many);
        turnLayer->clear();
        if(many)turnLayer->addItems(legal);
        int i=0;
        for(const auto &m:legal){
            if(many && (m.isEmpty() || !QString("URFDLB").contains(m[0]) || (m.size()>1 && m[1]!='\'')))continue;
            auto* k=new md::MdButton(m);k->setVariant(md::ButtonVariant::Tonal);k->setButtonShape(md::ButtonShape::Square);
            k->setMinimumSize(22,44);k->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);k->setAccessibleName("转动 "+m);
            moveButtons.insert(m,k);
            connect(k,&QPushButton::clicked,this,[this,m]{onTurn(m);});turns->addWidget(k,i/6,i%6);++i;
        }
    }
    void rearrange(const QStringList &mix,bool timed){
        QStringList sequence;
        if(traceKnown){
            const auto path=baseTrace+history.mid(0,pos);
            for(auto it=path.crbegin();it!=path.crend();++it)sequence<<rules.call("inverse",id,{*it}).toString();
        }
        auto next=traceKnown?state:solved;
        auto raised=clockPins();
        QList<Board::Turn> frames;
        for(const auto &move:sequence+mix){
            next=rules.call("turn",id,{next,move}).toString();
            frames.push_back({next,motionFor(move,raised),true});
        }
        if(!traceKnown)playBoard->showState(solved);
        mixed=mix;
        practice(next,timed,frames.isEmpty());
        playBoard->animate(frames);
        if(id=="clock")showPins(raised);
    }
    void newMix(){rearrange(Rules::strings(rules.call("scramble",id)),true);}
    void showCourse(int i){
        if(i<0||i>=lessons.size())return;
        auto c=lessons[i].toMap();caseText->setText(c["text"].toString()+"\n\n"+Rules::strings(c["moves"]).join(' '));
        lessonReplay->reset(id,def,c["start"].toString(),Rules::strings(c["moves"]),c["target"].toString());
    }
    void updatePaintSample(){
        const auto palette=def["palette"].toStringList();
        const auto index=colors->currentIndex();
        const bool visible=id.startsWith("pg-")&&index>=0&&index<palette.size();
        paintSample->setVisible(visible);
        if(visible){
            const auto color=QColor(palette[index]);
            auto ink=paintSample->palette();ink.setColor(QPalette::Window,color);
            paintSample->setPalette(ink);paintSample->setAccessibleName(colors->currentText()+" "+color.name());
        }
    }
    void drawEdit(){editBoard->showState(targetChoice->currentIndex()==1?b:a);}
    void edited(){if(cancellation)cancellation->cancel();++revision;drawEdit();answer->hide();solveMessage->setText("填好起点与目标，点击计算。");}
    void loadModel() {
        ++revision;id=catalog->currentData().toString();def=rules.call("definition",id).toMap();faces=Rules::strings(def["faces"]);
        legal=Rules::strings(def["moves"]);solved=def["solved"].toString();a=b=solved;traceA=traceB="[]";
        for(Board* view:{playBoard,editBoard})view->configure(id,def);
        rebuildTurns();colors->clear();
        const QMap<QString,QString> names={{"U","白"},{"R","红"},{"F","绿"},{"D","黄"},{"L","橙"},{"B","蓝"}};
        const bool special=id=="clock"||id=="sq1"||id=="gearshift";
        calibrate->setVisible(id=="mirror");
        if(id=="mirror"){def["dimensions"]=db.value("mirror.dimensions",QVariantMap{{"U",9},{"R",12},{"F",15},{"D",27},{"L",24},{"B",21},{"center",18}});for(auto*view:{playBoard,editBoard})view->configure(id,def);}
        pinControls->setVisible(id=="clock");
        showPins({});
        editFocus->clear();editFocus->addItem("立体全览");
        if(id=="clock")editFocus->addItems({"正面","背面"});
        else if(id=="sq1")editFocus->addItems({"上层","下层"});
        else if(!special)editFocus->addItems(faces);
        editFocus->setCurrentIndex(0);editFocus->setVisible(id!="gearshift");
        editHint->setText(id=="clock"?"选择整点，在立体魔表上点正、背面表盘。四个角的反面表针自动联动。":id=="sq1"?"选择实体角块或棱块，点上下层的 24 个扇区录入。角块连续占两格。点腰层切换方向。":"选择颜色，拖动立体模型查看各面，然后逐格录入。");
        playHint->setText(id=="clock"?"y2 翻面。按钮上的字母代表拨针组，数字代表拨动的格数。也可独立设置四枚拨针，选择转轮后步进。":id=="sq1"?"(x,y) 分别转动上下层，一格为 30°。/ 翻转右半体，切线被角块挡住时先调整层位。":"拖动查看各面，点面片或用下方按钮转层。′ 为逆向，2 为半圈。");
        if(id=="mirror"){
            editHint->setText("从当前贴面的内切缝量到银色外表面，选相应的厚度再点格。数字单位为毫米，六个中心固定。");
            playHint->setText("转层会改变轮廓。格上的数字是该银面厚度，左右、上下的块宽由同一实体的相邻面决定。按你的实物可校准七项尺寸。");
        } else if(id=="picture"){
            editHint->setText("非中心格按实体面颜色录入，箭头由所属角块或棱块决定。连续点同一中心，箭头每次顺时针转 90°。正对每个面读取箭头。");
            playHint->setText("转面时观察面片的箭头。复原需每一面颜色一致，而且六个中心的箭头都指向面图正上方。");
        } else if(id=="band222"){playHint->setText("A、B 代表两条捆绑组。会切开任一组的层禁止转动；先移动其他自由层。");}
        else if(id=="gearshift"){playHint->setText("八个角分别有 8 或 5 个齿。A 转动整体，其余字母代表拉开并只拨一侧。");editHint->setText("按角位逐个录齿位。大齿轮 0–7，小齿轮 0–4；0 表示与复原标记对齐。");}
        for(int i=0;i<faces.size();++i){
            const auto &f=faces[i];const bool geometric=id.startsWith("pg-");
            const auto base=id=="pyram"&&f=="L"?"蓝":names.value(f,f);
            colors->addItem(id=="mirror"?f+" · "+def["dimensions"].toMap()[f].toString()+" mm":special?def["labels"].toStringList().value(i):geometric?f:base+" · "+f,id=="gearshift"?QString::number(i):geometric||special?QString(QChar(65+i)):f);

        }
        updatePaintSample();
        lessons=rules.call("lessons",id).toList();{QSignalBlocker block(chapters);chapters->clear();for(const auto& l:lessons)chapters->addItem(l.toMap()["title"].toString());}
        showCourse(0);stopwatch.invalidate();inspecting=false;clockText->setText("0:00.00");newTimerMix();practice(solved);edited();showScores();
    }
    void newTimerMix(){timerMix=Rules::strings(rules.call("scramble",id));scrambleText->setText(timerMix.join(' '));}
    static qint64 effective(const QVariantMap& r) {
        return r["penalty"]=="DNF"?std::numeric_limits<qint64>::max():r["ms"].toLongLong()+(r["penalty"]=="+2"?2000:0);
    }
    static QString scoreTime(const QVariantMap& r) {
        return r["penalty"]=="DNF"?"DNF":formatTime(effective(r))+(r["penalty"]=="+2"?" +2":"");
    }
    void record(QString mode,qint64 ms,const QStringList &seq,QString penalty,QString who){
        QVariantList rows=db.value("scores").toList();
        rows.append(QVariantMap{{"id",QUuid::createUuid().toString(QUuid::WithoutBraces)},{"puzzle",id},{"player",who},{"mode",mode},{"ms",ms},{"penalty",penalty},{"at",QDateTime::currentMSecsSinceEpoch()},{"scramble",seq.join(' ')}});
        db.setValue("scores",rows);db.sync();showScores();
    }
    void showScores(){
        QVariantList matches,mine;
        for(const auto& val:db.value("scores").toList()){
            const auto row=val.toMap();
            if(row["puzzle"]!=id || (srMode->currentIndex()!=0 && row["mode"]!=(srMode->currentIndex()==1?"physical":"virtual")))continue;
            const bool personal=row["player"]==key(player->text());
            if(personal)mine<<val;
            if(everyone->isChecked()||personal)matches<<val;
        }
        std::stable_sort(mine.begin(),mine.end(),[](const QVariant&a,const QVariant&b){return a.toMap()["at"].toLongLong()<b.toMap()["at"].toLongLong();});
        QString average;
        if(mine.size()>=5){QList<qint64> t;for(qsizetype i=mine.size()-5;i<mine.size();++i)t<<effective(mine[i].toMap());
            std::sort(t.begin(),t.end());average="　个人 Ao5 "+(t[3]==std::numeric_limits<qint64>::max()?QString("DNF"):formatTime((t[1]+t[2]+t[3])/3));}
        if(mine.size()>=3){qint64 sum=0;bool dnf=false;for(qsizetype i=mine.size()-3;i<mine.size();++i){auto r=mine[i].toMap();if(r["penalty"]=="DNF")dnf=true;else sum+=effective(r);}
            average+="　Mo3 "+(dnf?QString("DNF"):formatTime(sum/3));}
        std::stable_sort(matches.begin(),matches.end(),[](const QVariant &a,const QVariant &b){return effective(a.toMap())<effective(b.toMap());});
        stats->setText(QString("本地成绩 %1 次").arg(matches.size())+average);scores->setRowCount(matches.size());rankedIds.clear();
        for(int n=0;n<matches.size();++n){
            const auto row=matches[n].toMap();rankedIds<<row["id"].toString();
            scores->setCellText(n,0,scoreTime(row));scores->setCellText(n,1,row["player"].toString());
            scores->setCellText(n,2,row["mode"]=="physical"?"实物":"虚拟");
            scores->setCellText(n,3,QDateTime::fromMSecsSinceEpoch(row["at"].toLongLong()).toString(Qt::ISODate));
        }
        showRecordDetails();
    }
    void showRecordDetails() {
        const int row=scores->currentRow();
        scoreDetail->setVisible(row>=0);
        if(row>=0)scoreDetail->setText(scores->cellText(row,1)+" · "+scores->cellText(row,3));
    }
    void changeScore(const QString &penalty){
        const auto ref=rankedIds.value(scores->currentRow());if(ref.isEmpty()){stats->setText("请先点选一条成绩。");return;}
        auto rows=db.value("scores").toList();
        for(int n=0;n<rows.size();++n){auto entry=rows[n].toMap();if(entry["id"]!=ref)continue;
            if(penalty.isEmpty()){
                if(!materialMessage(this,"删除成绩","删除选中的这一条本地成绩？","删除"))return;
                rows.removeAt(n);
            }else{entry["penalty"]=penalty;rows[n]=entry;}break;
        }
        db.setValue("scores",rows);db.sync();showScores();
    }
    void transfer(bool write){
        const auto path=chooseScoreFile(this,write);
        if(path.isEmpty())return;
        auto rows=db.value("scores").toList();
        if(write){QSaveFile file(path);if(path.startsWith("content://"))file.setDirectWriteFallback(true);if(!file.open(QIODevice::WriteOnly)){stats->setText(file.errorString());return;}
            auto bytes=QJsonDocument::fromVariant(QVariantMap{{"version",1},{"records",rows}}).toJson();
            if(file.write(bytes)!=bytes.size()||!file.commit()){stats->setText("成绩文件写入失败。");return;}stats->setText("已导出 "+QString::number(rows.size())+" 条成绩。");return;}
        QFile file(path);if(!file.open(QIODevice::ReadOnly)){stats->setText(file.errorString());return;}
        if(file.size()>20*1024*1024){stats->setText("成绩文件超过 20 MB。");return;}
        const auto doc=QJsonDocument::fromJson(file.readAll()).object();
        if(doc.value("version").toInt()!=1||!doc.value("records").isArray()){stats->setText("成绩文件格式或版本无效。");return;}
        QMap<QString,int> ids;for(int i=0;i<rows.size();++i)ids[rows[i].toMap()["id"].toString()]=i;
        for(const auto v:doc.value("records").toArray()){const auto r=v.toObject();const auto token=r["id"].toString(),who=r["player"].toString().trimmed(),mode=r["mode"].toString(),pen=r["penalty"].toString();
            if(token.isEmpty()||who.isEmpty()||!builtinIds.contains(r["puzzle"].toString())||!r["ms"].isDouble()||r["ms"].toDouble()<0||r["ms"].toDouble()>1e12||!r["at"].isDouble()||!r["scramble"].isString()||(mode!="physical"&&mode!="virtual")||(pen!="OK"&&pen!="+2"&&pen!="DNF")){stats->setText("有无法识别的成绩，导入已停止。");return;}
            if(ids.contains(token))rows[ids[token]]=r.toVariantMap();else{ids[token]=rows.size();rows<<r.toVariantMap();}
        }
        db.setValue("scores",rows);db.sync();showScores();
    }
    void solve(){
        if(worker->isRunning()){solveMessage->setText("正在结束上一次计算，请稍候再试。");return;}
        const auto checkA=rules.call("validate",id,{a}).toString(),checkB=rules.call("validate",id,{b}).toString();
        if(!checkA.isEmpty()||!checkB.isEmpty()){solveMessage->setText(!checkA.isEmpty()?"起点："+checkA:"目标："+checkB);return;}
        const int generation=revision;worker->setProperty("revision",generation);
        solveMessage->setText("正在本机计算…");answer->hide();solveProgress->show();solveProgress->setRunning(true);
        cancellation=std::make_shared<Cancellation>();
        worker->setFuture(QtConcurrent::run([model=id,start=a,target=b,ta=traceA,tb=traceB,limit=budget->currentData().toString(),token=cancellation]{
            try{Rules background(model=="333"||model=="222"||model=="mirror"||model=="picture"||model.startsWith("pg-"));ActiveRules active(token,background);return Result{Rules::strings(background.call("solve",model,{start,target,ta,tb,limit})),{}};}
            catch(const std::exception &e){return Result{{},QString::fromUtf8(e.what())};}
        }));
    }
    void calibrateMirror(){
        QDialog dialog(this);dialog.setWindowTitle("镜面尺寸 · 毫米");auto *card=dialogCard(dialog);QFormLayout form;card->addLayout(&form);
        auto dimensions=def["dimensions"].toMap();const QStringList keys={"U","R","F","D","L","B","center"};QList<md::MdInputNumber*> inputs;
        for(const QString& k:keys){auto *s=new md::MdInputNumber(&dialog);s->setRange(.1,500);s->setDecimals(1);s->setValue(dimensions[k].toDouble());inputs<<s;form.addRow(k=="center"?"中间切层宽":k+" 面厚度",s);}
        auto *actions=line(card);button(actions,"取消",[&]{dialog.reject();});button(actions,"保存",[&]{dialog.accept();},md::ButtonVariant::Filled);
        if(dialog.exec()!=QDialog::Accepted)return;
        for(int i=0;i<keys.size();++i)dimensions[keys[i]]=inputs[i]->value();
        auto json=QString::fromUtf8(QJsonDocument::fromVariant(dimensions).toJson(QJsonDocument::Compact));
        auto error=rules.call("calibrate","mirror",{json}).toString();
        if(!error.isEmpty()){materialMessage(this,"尺寸核对",error);return;}
        db.setValue("mirror.dimensions",dimensions);def["dimensions"]=dimensions;
        for(Board* board:{playBoard,editBoard})board->configure(id,def);
        const int selectedColor=colors->currentIndex();colors->clear();
        for(const QString &face:faces)colors->addItem(face+" · "+dimensions[face].toString()+" mm",face);
        colors->setCurrentIndex(selectedColor);
        showCourse(chapters->currentIndex());answer->hide();drawEdit();status();
    }
    void notices() {
        QDialog dlg(this);dlg.setWindowTitle("开源组件与许可");dlg.resize(520,640);
        auto *layout=dialogCard(dlg);ChoiceField list("许可文件");md::MdPlainTextEdit body;body.setReadOnly(true);
        const auto names=QDir(":/cube").entryList(QStringList{"*.txt"},QDir::Files);list.addItem("NOTICES.txt");for(const auto& n:names)if(n!="NOTICES.txt")list.addItem(n);
        auto open=[&]{QFile f(":/cube/"+list.currentText());if(f.open(QIODevice::ReadOnly))body.setPlainText(QString::fromUtf8(f.readAll()));};
        layout->addWidget(&list);layout->addWidget(&body);button(layout,"关闭",[&]{dlg.reject();});connect(&list,&md::MdSelect::currentTextChanged,&dlg,[&]{open();});open();dlg.exec();
    }
    void buildPlay(){
        auto *box=tab(tabs,pages,"练习");playStatus=label("");box->addWidget(playStatus);playBoard=createBoard(rules);box->addWidget(playBoard);
        playBoard->turn=[this](QString m){onTurn(m);};playHint=label("");box->addWidget(playHint);calibrate=button(box,"校准镜面尺寸",[this]{calibrateMirror();});
        pinControls=new QWidget;auto *pinBox=new QVBoxLayout(pinControls);pinBox->setContentsMargins(0,0,0,0);auto *pinRow=line(pinBox);
        for(auto name:QStringList{"UL","UR","DL","DR"}){
            auto *pin=new md::MdCheckBox(name);pin->setAccessibleName(name);
            auto *group=new QVBoxLayout;group->setSpacing(0);group->addWidget(label(name),0,Qt::AlignHCenter);group->addWidget(pin,0,Qt::AlignHCenter);
            pinRow->addLayout(group);pins<<pin;
            connect(pin,&QCheckBox::toggled,this,[this,name](bool checked){
                if(id!="clock")return;
                const auto after=clockPins();
                auto before=after.split(',',Qt::SkipEmptyParts);
                if(checked)before.removeAll(name);else before<<name;
                auto motion=rules.call("motion",id,{"pin:"+name}).toMap();
                motion["pinsBefore"]=before.join(',');
                playBoard->showState(state,motion);
                playBoard->setPins(after);
            });
        }
        auto *wheels=line(pinBox);wheel=new ChoiceField("转轮");wheel->addItems({"UL","UR","DL","DR"});wheels->addWidget(wheel);
        for(int n:{-1,1})button(wheels,n<0?"转轮 −1":"转轮 +1",[this,n]{
            QStringList raised;for(auto *pin:pins)if(pin->isChecked())raised<<pin->text();
            const auto seq=Rules::strings(rules.call("wheel",id,{raised.join(','),wheel->currentText(),QString::number(n)}));
            for(const auto& token:seq)onTurn(token);
        });box->addWidget(pinControls);
        turns=new QGridLayout;box->addLayout(turns);
        layerControls=new QWidget(box->parentWidget());auto* layerRow=new QHBoxLayout(layerControls);
        layerRow->setContentsMargins(0,0,0,0);turnLayer=new ChoiceField("选择转层");layerRow->addWidget(turnLayer,1);
        button(layerRow,"转动选定层",[this]{onTurn(turnLayer->currentText());});box->addWidget(layerControls);
        auto*r=line(box);button(r,"打乱",[this]{newMix();},md::ButtonVariant::Filled);button(r,"撤销",[this]{seek(-1);});button(r,"重做",[this]{seek(1);});button(r,"复位",[this]{rearrange({},false);});
    }
    void buildLearn(){
        auto *box=tab(tabs,pages,"教学");chapters=new ChoiceField("教学章节");box->addWidget(chapters);lessonReplay=new Replay(rules);box->addWidget(lessonReplay);
        caseText=label("");box->addWidget(caseText);lessonReplay->practice=[this](QString s){practice(s);};connect(chapters,&md::MdSelect::currentIndexChanged,this,[this](int i){showCourse(i);});
    }
    void buildSolve(){
        auto*box=tab(tabs,pages,"点色求解");auto*r=line(box);targetChoice=new ChoiceField("录入局面");targetChoice->addItems({"起点 A","目标 B"});colors=new ChoiceField("选择颜色或尺寸");r->addWidget(targetChoice);r->addWidget(colors);paintSample=new QLabel;paintSample->setFixedSize(20,20);paintSample->setAutoFillBackground(true);r->addWidget(paintSample);connect(colors,&md::MdSelect::currentIndexChanged,this,[this]{updatePaintSample();});
        editHint=label("");box->addWidget(editHint);editBoard=createBoard(rules);box->addWidget(editBoard);
        editFocus=new ChoiceField("观察面");box->insertWidget(1,editFocus);
        connect(editFocus,&md::MdSelect::currentIndexChanged,this,[this](int index){editBoard->focusFace(index-1);});
        editBoard->selectTile=[this](int i){if((id=="333"||id=="mirror")&&i%9==4)return;auto &s=targetChoice->currentIndex()?b:a;const auto ink=colors->currentData().toString();if(i>=0&&i<s.size()&&!ink.isEmpty()){if(id=="clock"||id=="sq1"||id=="gearshift")s=rules.call("edit",id,{s,QString::number(i),QString::number(id=="gearshift"?ink.toInt():ink.front().unicode()-65)}).toString();else if(id=="picture" && i%9==4){const int center=54+i/9;s[center]=QChar('0'+(s[center].digitValue()+1)%4);}else s[i]=ink.front();
            (targetChoice->currentIndex()?traceB:traceA).clear();edited();}};
        connect(targetChoice,&md::MdSelect::currentIndexChanged,this,[this]{drawEdit();});
        auto*c=line(box);button(c,"用练习局面",[this]{(targetChoice->currentIndex()?b:a)=state;(targetChoice->currentIndex()?traceB:traceA)=currentTrace();edited();});button(c,"重置所选",[this]{(targetChoice->currentIndex()?b:a)=solved;(targetChoice->currentIndex()?traceB:traceA)="[]";edited();});button(c,"复制 A 到 B",[this]{b=a;traceB=traceA;edited();});
        solveMessage=label("");auto *feedback=line(box);solveProgress=new md::MdLoadingIndicator;solveProgress->setAccessibleName("正在求解");solveProgress->setRunning(false);solveProgress->hide();feedback->addWidget(solveProgress);feedback->addWidget(solveMessage,1);auto* compute=line(box);budget=new ChoiceField("搜索时限");budget->addItem("搜索 6 秒","6000");budget->addItem("搜索 20 秒","20000");budget->addItem("搜索 60 秒","60000");compute->addWidget(budget);
        button(compute,"计算 A → B",[this]{solve();},md::ButtonVariant::Filled);button(compute,"取消",[this]{if(worker->isRunning()&&cancellation){cancellation->cancel();++revision;solveMessage->setText("已取消本次计算。");}});answer=new Replay(rules);box->addWidget(answer);answer->hide();answer->practice=[this](QString s){practice(s);};
        worker=new QFutureWatcher<Result>(this);connect(worker,&QFutureWatcher<Result>::finished,this,[this]{
            solveProgress->setRunning(false);solveProgress->hide();
            if(worker->property("revision").toInt()!=revision)return;
            const auto result=worker->result();if(!result.error.isEmpty()){solveMessage->setText(result.error);return;}
            solveMessage->setText(result.moves.isEmpty()?"两局面相同，0 步。":result.moves.size()<=70?result.moves.join(' '):QString("共 %1 步。%2 … 可逐步回放，或复制完整公式。").arg(result.moves.size()).arg(result.moves.mid(0,36).join(' ')));answer->reset(id,def,a,result.moves,b);answer->show();
        });
    }
    void buildTime(){
        auto*box=tab(tabs,pages,"计时与榜单");player=new md::MdTextField(db.value("player","我").toString());player->setLabelText("本地玩家");player->setAccessibleName("本地玩家");box->addWidget(player);
        connect(player,&QLineEdit::editingFinished,this,[this]{db.setValue("player",key(player->text()));showScores();});
        scrambleText=label("");box->addWidget(scrambleText);clockText=label("0:00.00");clockText->setFont(md::MdTypeScale::font(md::TypeStyle::HeadlineLarge));box->addWidget(clockText);
        inspection=new md::MdSwitch;inspection->setAccessibleName("计入 15 秒观察");auto *observe=line(box);observe->addWidget(label("计入 15 秒观察"));observe->addWidget(inspection);
        auto*r=line(box);button(r,"开始 / 停止",[this]{
            if(!stopwatch.isValid()){timePlayer=key(player->text());timePenalty="OK";inspecting=inspection->isChecked();stopwatch.start();return;}
            const auto time=stopwatch.elapsed();
            if(inspecting){timePenalty=time>=17000?"DNF":time>=15000?"+2":"OK";inspecting=false;stopwatch.restart();return;}
            stopwatch.invalidate();clockText->setText(timePenalty=="DNF"?QString("DNF"):formatTime(time+(timePenalty=="+2"?2000:0)));record("physical",time,timerMix,timePenalty,timePlayer);newTimerMix();
        },md::ButtonVariant::Filled);
        button(r,"换打乱",[this]{if(!stopwatch.isValid())newTimerMix();});
        clockTicker.setInterval(48);connect(&clockTicker,&QTimer::timeout,this,[this]{if(stopwatch.isValid())clockText->setText((inspecting?"观察 ":"")+formatTime(stopwatch.elapsed()));});clockTicker.start();
        srMode=new ChoiceField("成绩类型");srMode->addItems({"全部模式","实物","虚拟"});box->addWidget(srMode);everyone=new md::MdSwitch;everyone->setAccessibleName("全部本地玩家");auto *players=line(box);players->addWidget(label("全部本地玩家"));players->addWidget(everyone);connect(everyone,&QCheckBox::toggled,this,[this]{showScores();});
        stats=label("");box->addWidget(stats);scores=new md::MdTable;scores->setColumnCount(4);scores->setAccessibleName("本地成绩");scores->setHorizontalHeaderLabels({"用时","玩家","模式","日期"});
        auto *scoreScroll=scrollTable(scores);scoreScroll->setMinimumHeight(190);box->addWidget(scoreScroll);
        scoreDetail=label("");box->addWidget(scoreDetail);connect(scores,&md::MdTable::currentRowChanged,this,[this]{showRecordDetails();});
        auto* actions=line(box);for(auto penalty:QStringList{"OK","+2","DNF",""})button(actions,penalty.isEmpty()?"删除":penalty,[this,penalty]{changeScore(penalty);});
        auto* files=line(box);button(files,"导出成绩",[this]{transfer(true);});button(files,"导入成绩",[this]{transfer(false);});connect(srMode,&md::MdSelect::currentIndexChanged,this,[this]{showScores();});
    }
public:
    bool exercise(const QString &folder){
        pages->setAnimated(false);
        resize(390,844);show();
        const bool save=!folder.isEmpty();
        if(save && !QDir().mkpath(folder))return false;
        Collection referenceCheck(this);if(!referenceCheck.selfTest())return false;
        if(save){referenceCheck.resize(375,620);referenceCheck.show();QApplication::processEvents();
            if(!referenceCheck.grab().save(QDir(folder).filePath("collection-search.png")))return false;
            referenceCheck.reject();}
        auto snapshot=[&](const QString &name){QApplication::processEvents();return !save||grab().save(QDir(folder).filePath(name+".png"));};
        // Exercise the rendered controls on the production widget tree, including the
        // signal path from each tab to its live page and the local timer database.
        auto clickAction=[&](QWidget *pane,const QString &text){
            for(auto *action:pane->findChildren<md::MdButton*>())
                if(action->isVisible()&&action->isEnabled()&&action->text()==text){action->click();return true;}
            return false;
        };
        const auto observeTurn=[&](QWidget *pane,const QString &move){
            auto *animation=playBoard->findChild<QVariantAnimation*>("puzzleTurn");
            const auto start=playBoard->grab().toImage();
            if(!animation||!clickAction(pane,move)||animation->state()!=QAbstractAnimation::Running){
                qWarning()<<"Could not start the rendered turn"<<id<<move;
                return false;
            }
            animation->setCurrentTime(animation->duration()/2);
            const auto middle=playBoard->grab().toImage();
            animation->setCurrentTime(animation->duration());
            if(middle==start||middle==playBoard->grab().toImage()){
                qWarning()<<"Missing distinct intermediate geometry"<<id<<move;
                return false;
            }
            return !save||middle.save(QDir(folder).filePath(id+"-mid-turn.png"));
        };
        catalog->setCurrentIndex(catalog->findData("333"));
        tabs->tabAt(0)->click();
        auto *practicePage=pages->widget(0);
        if(!practicePage->isVisible()||!clickAction(practicePage,"复位"))return false;
        if(!observeTurn(practicePage,"R")||pos!=1||state==solved||!clickAction(practicePage,"撤销")||state!=solved)return false;
        const auto viewActions=playBoard->findChildren<md::MdButton*>();
        if(viewActions.size()!=3)return false;
        for(auto *action:viewActions)action->click();
        tabs->tabAt(3)->click();
        if(!pages->widget(3)->isVisible()||!player->isVisible())return false;
        const int before=db.value("scores").toList().size();
        if(!clickAction(pages->widget(3),"开始 / 停止")||!stopwatch.isValid())return false;
        if(!clickAction(pages->widget(3),"开始 / 停止")||stopwatch.isValid()||db.value("scores").toList().size()!=before+1)return false;
        if(!snapshot("timer-material"))return false;
        tabs->tabAt(0)->click();
        for(const auto &model:QStringList{"333","222","pyram","clock","sq1","mirror","band222","gearshift","picture"}){
            const int i=catalog->findData(model);if(i<0)return false;catalog->setCurrentIndex(i);QApplication::processEvents();
            if(lessons.isEmpty()||!snapshot(model+"-practice"))return false;
            if(model=="clock"&&!observeTurn(practicePage,"y2"))return false;
            if(model=="sq1"&&!observeTurn(practicePage,"/"))return false;
            if(model=="gearshift"&&!observeTurn(practicePage,"U"))return false;
            for(auto *scroll:findChildren<QScrollArea*>())if(scroll->isVisible()&&scroll->widget()->width()>scroll->viewport()->width()+1)return false;
            tabs->setCurrentIndex(1);showCourse(0);
            if(!snapshot(model+"-lesson"))return false;
            const auto course=lessons.first().toMap();
            practice(course["start"].toString());for(const auto& step:Rules::strings(course["moves"])){
                try{state=rules.call("turn",id,{state,step}).toString();}catch(...){return false;}
            }
            if(state!=course["target"].toString())return false;
            tabs->setCurrentIndex(2);targetChoice->setCurrentIndex(0);drawEdit();
            if(!snapshot(model+"-editor"))return false;
        }
        const int largest=catalog->findData("pg-40x40x40");
        if(largest<0)return false;
        catalog->setCurrentIndex(largest);
        QApplication::processEvents();
        if(!observeTurn(practicePage,"F"))return false;
        return true;
    }
    ~Window() override {if(cancellation)cancellation->cancel();}
    Window(){
        setWindowTitle("Cube · 魔方练习台");auto *root=new QVBoxLayout(this);root->setContentsMargins(8,8,8,8);
        catalog=new ChoiceField("魔方型号");for(const auto &v:rules.call("catalog").toList()){auto e=v.toMap();builtinIds<<e["id"].toString();catalog->addItem(e["name"].toString(),e["id"]);}
        auto *bar=line(root);bar->addWidget(catalog,1);auto *library=new md::MdButton("收藏资料");library->setVariant(md::ButtonVariant::Tonal);library->setSizePolicy(QSizePolicy::Fixed,QSizePolicy::Fixed);bar->addWidget(library);
        connect(library,&QPushButton::clicked,this,[this]{Collection dialog(this);if(dialog.exec()==QDialog::Accepted){
            const int i=catalog->findData(dialog.selectedModel());if(i>=0){catalog->setCurrentIndex(i);tabs->setCurrentIndex(0);}
        }});
        auto *about=new md::MdIconButton("info");about->setAccessibleName("开源组件与许可");bar->addWidget(about);connect(about,&QPushButton::clicked,this,[this]{notices();});tabs=new md::MdTabs;tabs->setAccessibleName("主导航");pages=new md::MdStackedWidget;root->addWidget(tabs);root->addWidget(pages,1);connect(tabs,&md::MdTabs::currentChanged,pages,&md::MdStackedWidget::setCurrentIndex);buildPlay();buildLearn();buildSolve();buildTime();
        connect(catalog,&md::MdSelect::currentIndexChanged,this,[this]{loadModel();});
        connect(tabs,&md::MdTabs::currentChanged,this,[this](int index){if(index!=1)lessonReplay->stop();if(index!=2)answer->stop();});
        resize(520,740);loadModel();
    }
};
}
int main(int argc,char **argv){
    md::MdDesign::configureHighDpi();
    QApplication app(argc,argv);
    const int fontId = QFontDatabase::addApplicationFont(":/cube/fonts/CubeHan-Regular.otf");
    const QStringList fallback = QFontDatabase::applicationFontFamilies(fontId);
    if (fallback.isEmpty()) { qCritical("Unable to load the bundled Han font"); return 1; }
    md::MdTypeScale::setCjkFallbackFamilies(fallback + md::MdTypeScale::cjkFallbackFamilies());
    QFontDatabase::addApplicationFallbackFontFamily(QChar::Script_Han, fallback.first());
    md::MdDesign::initialize(&app,"zh-Hans");
    auto &theme=md::MdTheme::instance();theme.setThemeMode(md::ThemeMode::Light);
    theme.setSeedColor(QColor("#5248a6"));theme.setSchemeVariant(md::SchemeVariant::Expressive);theme.setDynamicColor(true);
    auto palette=app.palette();palette.setColor(QPalette::Window,theme.color(md::ColorRole::Surface));
    palette.setColor(QPalette::WindowText,theme.color(md::ColorRole::OnSurface));app.setPalette(palette);
    QCoreApplication::setOrganizationName("DeepShawn");QCoreApplication::setApplicationName("Cube");
    try{
        if(app.arguments().contains("--self-test")){
            // Exercise the shaping path used by Material widgets, including on a
            // Windows runner with no installed Simplified Chinese language pack.
            QTextLayout chinese(QStringLiteral("魔方教学计时成绩"), md::MdTypeScale::font(md::TypeStyle::BodyMedium));
            chinese.beginLayout();
            chinese.createLine();
            chinese.endLayout();
            const auto runs = chinese.glyphRuns();
            if (runs.isEmpty()) { qCritical("Han text was not shaped"); return 7; }
            for (const auto &run : runs) {
                if (run.glyphIndexes().contains(0)) { qCritical("Missing Chinese glyph in Material type scale"); return 7; }
            }
            Rules engine(true);
            for(const auto &entry:engine.call("catalog").toList()){
                const QString id=entry.toMap()["id"].toString();const auto d=engine.call("definition",id).toMap();const QString solved=d["solved"].toString();
                const auto moves=Rules::strings(d["moves"]);if(moves.isEmpty())return 2;
                const auto scene=d["scene"].toMap();
                const auto motion=engine.call("motion",id,{moves.first(),solved}).toMap();
                const bool rigid=motion["axis"].toList().size()==3||!motion["rig"].toMap()["transforms"].toList().isEmpty();
                if(scene["polygons"].toList().isEmpty()||!rigid){qWarning()<<"Missing rigid motion"<<id;return 8;}
                QString scrambled=solved;
                const auto mix=id.startsWith("pg-")?QStringList{moves.first()}:Rules::strings(engine.call("scramble",id));
                for(const auto &m:mix)scrambled=engine.call("turn",id,{scrambled,m}).toString();
                if(scrambled==solved)scrambled=engine.call("turn",id,{solved,moves.first()}).toString();
                if(!engine.call("validate",id,{scrambled}).toString().isEmpty())return 3;
                const auto goal=id.startsWith("pg-")?solved:engine.call("turn",id,{solved,moves.last()}).toString();
                const auto traced=QString::fromUtf8(QJsonDocument(QJsonArray::fromStringList(mix)).toJson(QJsonDocument::Compact));
                const QStringList query=id.startsWith("pg-")?QStringList{scrambled,goal,traced,"[]"}:QStringList{scrambled,goal};
                for(const auto &m:Rules::strings(engine.call("solve",id,query)))scrambled=engine.call("turn",id,{scrambled,m}).toString();
                if(scrambled!=goal||engine.call("lessons",id).toList().isEmpty())return 4;
                const QString moved=engine.call("turn",id,{solved,mix.first()}).toString();
                if(engine.call("unturn",id,{moved,mix.first()}).toString()!=solved)return 6;
                qInfo()<<id<<"native rules and A→B passed";
            }
            QTemporaryDir isolated;QSettings::setPath(QSettings::NativeFormat,QSettings::UserScope,isolated.path());app.setApplicationName("CubeSelfTest");
            const auto args=app.arguments();const int capture=args.indexOf("--capture-dir");Window window;
            return window.exercise(capture<0?QString():args.value(capture+1))?0:5;
        }
        Window w;w.show();return app.exec();
    }catch(const std::exception &e){qCritical("%s",e.what());return 1;}
}
