#include <QtWidgets>
#include <QtConcurrent>
#include <QElapsedTimer>
#include "board.hpp"
#include "engine.hpp"
#include "paint.hpp"

namespace {
QString formatTime(qint64 ms) {
    return QString("%1:%2.%3").arg(ms/60000).arg(ms/1000%60,2,10,QChar('0')).arg(ms%1000/10,2,10,QChar('0'));
}
class GlassAction final : public QPushButton {
    QVariantAnimation pulse;
    qreal amount=0;
    QImage surface;
protected:
    void paintEvent(QPaintEvent*) override {
        QPainter p(this); p.setRenderHint(QPainter::Antialiasing);
        const QRectF body=QRectF(rect()).adjusted(3-amount*1.8,3-amount*1.8,-3+amount*1.8,-3+amount*1.8);
        if(surface.size()!=size()&&width()>0&&height()>0){
            liquidui::Paint optics;optics.begin(width(),height(),1,liquidui::rgb(0xedf3ef));
            const liquidui::Rect canvas{0,0,float(width()),float(height())};
            optics.gradient(canvas,9,115,{{liquidui::rgb(0xb9dbca),0},{liquidui::rgb(0xe4eaf5),1}});
            optics.glass(canvas.inset(1,1),11,liquidui::rgb(0xffffff,.23f));
            surface=QImage(reinterpret_cast<const uchar*>(optics.pixels()),width(),height(),QImage::Format_ARGB32).copy();
        }
        QPainterPath clip;clip.addRoundedRect(body,11,11);p.setClipPath(clip);p.drawImage(body,surface);
        p.setClipping(false);p.setBrush(Qt::NoBrush);p.setPen(QPen(hasFocus()?QColor("#367e6a"):QColor("#a4c3b6"),hasFocus()?2:1));p.drawRoundedRect(body,11,11);
        p.setPen(isEnabled()?QColor("#183c31"):QColor("#87958e"));p.drawText(rect(),Qt::AlignCenter,text());
    }
    void animate(qreal to){pulse.stop();pulse.setStartValue(amount);pulse.setEndValue(to);pulse.start();}
public:
    explicit GlassAction(const QString &text):QPushButton(text) {
        setMinimumHeight(38);setSizePolicy(QSizePolicy::MinimumExpanding,QSizePolicy::Fixed);
        pulse.setDuration(250);pulse.setEasingCurve(QEasingCurve::OutCubic);
        connect(&pulse,&QVariantAnimation::valueChanged,this,[this](const QVariant& v){amount=v.toDouble();update();});
        connect(this,&QPushButton::pressed,this,[this]{animate(1);});
        connect(this,&QPushButton::released,this,[this]{animate(0);});
    }
};
QLabel* label(const QString &text) {auto *l=new QLabel(text);l->setWordWrap(true);l->setTextFormat(Qt::PlainText);return l;}
QPushButton* button(QLayout *row,const QString &s,std::function<void()> fn){
    auto *b=new GlassAction(s); row->addWidget(b);QObject::connect(b,&QPushButton::clicked,b,std::move(fn));return b;
}
QHBoxLayout* line(QVBoxLayout* parent){auto *r=new QHBoxLayout; r->setSpacing(4);parent->addLayout(r);return r;}
QVBoxLayout* tab(QTabWidget* tabs,const QString &name){
    auto *sc=new QScrollArea; sc->setWidgetResizable(true);sc->setFrameShape(QFrame::NoFrame);
    auto *body=new QWidget; auto *layout=new QVBoxLayout(body);layout->setContentsMargins(8,8,8,8);layout->setAlignment(Qt::AlignTop);
    sc->setWidget(body);tabs->addTab(sc,name);return layout;
}

class Replay final : public QWidget {
    Rules &rules;
    QString id;
    QStringList frames,moves;
    int at=0;
    Board *board;
    QLabel *status;
    QPushButton *back,*forward,*play;
    QTimer timer;
    void refresh(){
        board->showState(frames.value(at));
        status->setText(QString("第 %1 / %2 步　%3").arg(at).arg(moves.size()).arg(at<moves.size()?"下一步 "+moves[at]:"已到末步"));
        back->setEnabled(at>0); forward->setEnabled(at<moves.size());
        if(at>=moves.size())timer.stop();
        play->setText(timer.isActive()?"暂停":at==moves.size()?"重播":"播放");
    }
public:
    std::function<void(QString)> practice;
    explicit Replay(Rules &r):rules(r){
        auto *box=new QVBoxLayout(this);box->setContentsMargins(0,0,0,0);
        board=new Board;box->addWidget(board);status=label("");box->addWidget(status);
        auto *buttons=line(box);
        back=button(buttons,"上一步",[this]{timer.stop();if(at>0)--at;refresh();});
        play=button(buttons,"播放",[this]{if(timer.isActive())timer.stop();else if(!moves.isEmpty()){if(at==moves.size())at=0;timer.start();}refresh();});
        forward=button(buttons,"下一步",[this]{timer.stop();if(at<moves.size())++at;refresh();});
        auto *extras=line(box);auto *speed=new QComboBox;speed->addItems({"慢速","标准","快速"});speed->setCurrentIndex(1);extras->addWidget(speed);
        button(extras,"从此步跟练",[this]{timer.stop();if(!frames.isEmpty()&&practice)practice(frames[at]);});
        timer.setInterval(850);
        connect(speed,&QComboBox::currentIndexChanged,this,[this](int i){timer.setInterval(i==0?1500:i==1?850:400);});
        connect(&timer,&QTimer::timeout,this,[this]{if(at<moves.size())++at;refresh();});
    }
    void reset(const QString &puzzle,const QVariantMap& def,const QString &state,const QStringList& seq){
        timer.stop();id=puzzle;at=0;moves=seq;frames={state};
        for(const QString& m:moves) frames.append(rules.call("turn",id,{frames.last(),m}).toString());
        board->configure(id,def);refresh();
    }
    void stop(){timer.stop();refresh();}
};

struct Result { QStringList moves; QString error; };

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
    QComboBox *catalog,*chapters,*colors,*targetChoice,*srMode;
    QTabWidget *tabs;
    QLineEdit *player;
    Board *playBoard,*editBoard;
    QLabel *playStatus,*caseText,*solveMessage,*clockText,*stats,*scrambleText;
    QTableWidget *scores;
    QGridLayout *turns;
    Replay *lessonReplay,*answer;
    QFutureWatcher<Result> *worker;
    QElapsedTimer stopwatch,virtualTime;
    QTimer clockTicker;
    bool ranked=false;
    QSettings db;
    QStringList timerMix;
    static QString key(QString raw){return raw.trimmed().isEmpty()?QStringLiteral("我"):raw.trimmed();}
    void status(){
        playBoard->showState(state);
        playStatus->setText(QString("%1 · %2 步").arg(state==solved?"已复原":ranked?"计时练习":"自由练习").arg(pos));
    }
    void practice(QString start,bool timed=false){
        virtualTime.invalidate();ranked=timed;traceKnown=start==solved||timed;baseTrace=timed?mixed:QStringList{};state=start;trail={start};pos=0;history.clear();tabs->setCurrentIndex(0);status();
    }
    void onTurn(const QString &m) {
        if(!legal.contains(m))return;
        if(ranked && !virtualTime.isValid())virtualTime.start();
        state=rules.call("turn",id,{state,m}).toString();trail=trail.mid(0,pos+1);history=history.mid(0,pos);trail<<state;history<<m;++pos;
        if(ranked&&state==solved){record("虚拟",virtualTime.elapsed(),mixed);ranked=false;virtualTime.invalidate();}
        status();
    }
    void rebuildTurns() {
        while(auto *item=turns->takeAt(0)){delete item->widget();delete item;}
        for(int i=0;i<legal.size();++i){auto m=legal[i];auto* k=new GlassAction(m);k->setAccessibleName("转动 "+m);
            connect(k,&QPushButton::clicked,this,[this,m]{onTurn(m);});turns->addWidget(k,i/6,i%6);}
    }
    void newMix(){mixed=Rules::strings(rules.call("scramble",id));QString s=solved;for(const auto&m:mixed)s=rules.call("turn",id,{s,m}).toString();practice(s,true);}
    void showCourse(int i){
        if(i<0||i>=lessons.size())return;
        auto c=lessons[i].toMap();caseText->setText(c["text"].toString()+"\n\n"+Rules::strings(c["moves"]).join(' '));
        lessonReplay->reset(id,def,c["start"].toString(),Rules::strings(c["moves"]));
    }
    void drawEdit(){editBoard->showState(targetChoice->currentIndex()==1?b:a);}
    void edited(){++revision;drawEdit();answer->hide();solveMessage->setText("填好起点与目标，点击计算。");}
    void loadModel() {
        ++revision;id=catalog->currentData().toString();def=rules.call("definition",id).toMap();faces=Rules::strings(def["faces"]);
        legal=Rules::strings(def["moves"]);solved=def["solved"].toString();a=b=solved;traceA=traceB="[]";
        for(Board* view:{playBoard,editBoard})view->configure(id,def);
        rebuildTurns();colors->clear();
        const QMap<QString,QString> names={{"U","白"},{"R","红"},{"F","绿"},{"D","黄"},{"L","橙"},{"B","蓝"}};
        for(int i=0;i<faces.size();++i){
            const auto &f=faces[i];const bool geometric=id.startsWith("pg-");
            const auto base=id=="pyram"&&f=="L"?"蓝":names.value(f,f);
            colors->addItem(geometric?f:base+" · "+f,geometric?QString(QChar(65+i)):f);
            if(geometric)colors->setItemData(i,QColor(def["palette"].toStringList().value(i)),Qt::DecorationRole);
        }
        lessons=rules.call("lessons",id).toList();{QSignalBlocker block(chapters);chapters->clear();for(const auto& l:lessons)chapters->addItem(l.toMap()["title"].toString());}
        showCourse(0);stopwatch.invalidate();clockText->setText("0:00.00");newTimerMix();practice(solved);edited();showScores();
    }
    void newTimerMix(){timerMix=Rules::strings(rules.call("scramble",id));scrambleText->setText(timerMix.join(' '));}
    void record(const QString &mode,qint64 ms,const QStringList &seq){
        QVariantList rows=db.value("scores").toList();
        rows.append(QVariantMap{{"puzzle",id},{"player",key(player->text())},{"mode",mode},{"ms",ms},{"date",QDateTime::currentDateTime().toString(Qt::ISODate)},{"mix",seq.join(' ')}});
        db.setValue("scores",rows);db.sync();showScores();
    }
    void showScores(){
        QVariantList data=db.value("scores").toList(),matches;
        for(const auto& val:data){auto row=val.toMap();if(row["puzzle"]==id && row["player"]==key(player->text()) && (srMode->currentIndex()==0||row["mode"]==srMode->currentText()))matches.append(val);}
        QString average;
        if(matches.size()>=5){QList<qint64> t;for(qsizetype i=matches.size()-5;i<matches.size();++i)t<<matches[i].toMap()["ms"].toLongLong();
            std::sort(t.begin(),t.end());average="　近 5 次均值 "+formatTime((t[1]+t[2]+t[3])/3);}
        std::stable_sort(matches.begin(),matches.end(),[](const QVariant &a,const QVariant &b){return a.toMap()["ms"].toLongLong()<b.toMap()["ms"].toLongLong();});
        stats->setText(QString("本地成绩 %1 次").arg(matches.size())+average);scores->setRowCount(matches.size());
        for(int n=0;n<matches.size();++n){auto row=matches[n].toMap();scores->setItem(n,0,new QTableWidgetItem(formatTime(row["ms"].toLongLong())));scores->setItem(n,1,new QTableWidgetItem(row["mode"].toString()));scores->setItem(n,2,new QTableWidgetItem(row["date"].toString()));}
    }
    void solve(){
        if(worker->isRunning())return;
        const auto checkA=rules.call("validate",id,{a}).toString(),checkB=rules.call("validate",id,{b}).toString();
        if(!checkA.isEmpty()||!checkB.isEmpty()){solveMessage->setText(!checkA.isEmpty()?"起点："+checkA:"目标："+checkB);return;}
        const int generation=revision;worker->setProperty("revision",generation);
        solveMessage->setText("正在本机计算…");answer->hide();
        worker->setFuture(QtConcurrent::run([model=id,start=a,target=b,ta=traceA,tb=traceB]{
            try{Rules background(model=="333"||model=="222");return Result{Rules::strings(background.call("solve",model,{start,target,ta,tb})),{}};}
            catch(const std::exception &e){return Result{{},QString::fromUtf8(e.what())};}
        }));
    }
    void buildPlay(){
        auto *box=tab(tabs,"练习");playStatus=label("");box->addWidget(playStatus);playBoard=new Board;box->addWidget(playBoard);
        playBoard->turn=[this](QString m){onTurn(m);};box->addWidget(label("点展开图或用下方的转层键。U 是上面，′ 为逆时针，2 为半圈。金字塔小写字母转动小尖。"));
        turns=new QGridLayout;box->addLayout(turns);
        auto*r=line(box);button(r,"打乱",[this]{newMix();});button(r,"撤销",[this]{if(pos>0){state=trail[--pos];ranked=false;status();}});button(r,"重做",[this]{if(pos+1<trail.size()){state=trail[++pos];ranked=false;status();}});button(r,"复位",[this]{practice(solved);});
    }
    void buildLearn(){
        auto *box=tab(tabs,"教学");chapters=new QComboBox;box->addWidget(chapters);lessonReplay=new Replay(rules);box->addWidget(lessonReplay);
        caseText=label("");box->addWidget(caseText);lessonReplay->practice=[this](QString s){practice(s);};connect(chapters,&QComboBox::currentIndexChanged,this,[this](int i){showCourse(i);});
    }
    void buildSolve(){
        auto*box=tab(tabs,"点色求解");auto*r=line(box);targetChoice=new QComboBox;targetChoice->addItems({"起点 A","目标 B"});colors=new QComboBox;r->addWidget(targetChoice);r->addWidget(colors);
        box->addWidget(label("选择颜色，逐格填写当前面。A 为手上的局面，B 默认为复原态。"));editBoard=new Board;box->addWidget(editBoard);
        editBoard->selectTile=[this](int i){if(id=="333"&&i%9==4)return;auto &s=targetChoice->currentIndex()?b:a;const auto ink=colors->currentData().toString();if(i>=0&&i<s.size()&&!ink.isEmpty()){s[i]=ink.front();(targetChoice->currentIndex()?traceB:traceA).clear();edited();}};
        connect(targetChoice,&QComboBox::currentIndexChanged,this,[this]{drawEdit();});
        auto*c=line(box);button(c,"用练习局面",[this]{(targetChoice->currentIndex()?b:a)=state;(targetChoice->currentIndex()?traceB:traceA)=currentTrace();edited();});button(c,"重置所选",[this]{(targetChoice->currentIndex()?b:a)=solved;(targetChoice->currentIndex()?traceB:traceA)="[]";edited();});button(c,"复制 A 到 B",[this]{b=a;traceB=traceA;edited();});
        solveMessage=label("");box->addWidget(solveMessage);button(box,"计算 A → B",[this]{solve();});answer=new Replay(rules);box->addWidget(answer);answer->hide();answer->practice=[this](QString s){practice(s);};
        worker=new QFutureWatcher<Result>(this);connect(worker,&QFutureWatcher<Result>::finished,this,[this]{
            if(worker->property("revision").toInt()!=revision)return;
            const auto result=worker->result();if(!result.error.isEmpty()){solveMessage->setText(result.error);return;}
            solveMessage->setText(result.moves.isEmpty()?"两局面相同，0 步。":result.moves.join(' '));answer->reset(id,def,a,result.moves);answer->show();
        });
    }
    void buildTime(){
        auto*box=tab(tabs,"计时与榜单");player=new QLineEdit(db.value("player","我").toString());player->setPlaceholderText("本地玩家");box->addWidget(player);
        connect(player,&QLineEdit::editingFinished,this,[this]{db.setValue("player",key(player->text()));showScores();});
        scrambleText=label("");box->addWidget(scrambleText);clockText=label("0:00.00");clockText->setStyleSheet("font-size:32px;font-weight:600");box->addWidget(clockText);
        auto*r=line(box);button(r,"开始 / 停止",[this]{if(stopwatch.isValid()){auto time=stopwatch.elapsed();stopwatch.invalidate();clockText->setText(formatTime(time));record("实物",time,timerMix);newTimerMix();}else stopwatch.start();});
        button(r,"换打乱",[this]{if(!stopwatch.isValid())newTimerMix();});
        clockTicker.setInterval(48);connect(&clockTicker,&QTimer::timeout,this,[this]{if(stopwatch.isValid())clockText->setText(formatTime(stopwatch.elapsed()));});clockTicker.start();
        srMode=new QComboBox;srMode->addItems({"全部模式","实物","虚拟"});box->addWidget(srMode);stats=label("");box->addWidget(stats);scores=new QTableWidget(0,3);scores->setHorizontalHeaderLabels({"用时","模式","日期"});scores->horizontalHeader()->setSectionResizeMode(QHeaderView::ResizeToContents);
        scores->setEditTriggers(QAbstractItemView::NoEditTriggers);box->addWidget(scores);connect(srMode,&QComboBox::currentIndexChanged,this,[this]{showScores();});
    }
public:
    Window(){
        setWindowTitle("Cube · 魔方练习台");auto *root=new QVBoxLayout(this);root->setContentsMargins(8,8,8,8);
        catalog=new QComboBox;for(const auto &v:rules.call("catalog").toList()){auto e=v.toMap();catalog->addItem(e["name"].toString(),e["id"]);}
        root->addWidget(catalog);tabs=new QTabWidget;root->addWidget(tabs);buildPlay();buildLearn();buildSolve();buildTime();
        connect(catalog,&QComboBox::currentIndexChanged,this,[this]{loadModel();});
        connect(tabs,&QTabWidget::currentChanged,this,[this](int index){if(index!=1)lessonReplay->stop();if(index!=2)answer->stop();});
        resize(520,740);loadModel();
    }
};
}
int main(int argc,char **argv){
    QApplication app(argc,argv);QCoreApplication::setOrganizationName("DeepShawn");QCoreApplication::setApplicationName("Cube");
    try{
        if(app.arguments().contains("--self-test")){
            Rules engine(true);
            for(const auto &entry:engine.call("catalog").toList()){
                const QString id=entry.toMap()["id"].toString();const auto d=engine.call("definition",id).toMap();const QString solved=d["solved"].toString();
                const auto moves=Rules::strings(d["moves"]);if(moves.isEmpty())return 2;
                QString scrambled=solved;
                const auto mix=id.startsWith("pg-")?QStringList{moves.first()}:Rules::strings(engine.call("scramble",id));
                for(const auto &m:mix)scrambled=engine.call("turn",id,{scrambled,m}).toString();
                if(scrambled==solved)scrambled=engine.call("turn",id,{solved,moves.first()}).toString();
                if(!engine.call("validate",id,{scrambled}).toString().isEmpty())return 3;
                const auto goal=id.startsWith("pg-")?solved:engine.call("turn",id,{solved,moves.last()}).toString();
                for(const auto &m:Rules::strings(engine.call("solve",id,{scrambled,goal})))scrambled=engine.call("turn",id,{scrambled,m}).toString();
                if(scrambled!=goal||engine.call("lessons",id).toList().isEmpty())return 4;
                qInfo()<<id<<"native rules and A→B passed";
            }
            Window window;window.show();app.processEvents();return 0;
        }
        Window w;w.show();return app.exec();
    }catch(const std::exception &e){qCritical("%s",e.what());return 1;}
}
