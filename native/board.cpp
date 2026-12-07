#include "board.hpp"
#include <QMouseEvent>
#include <QMap>
#include <QLineF>
#include <cmath>
#include <QToolButton>
#include <QHBoxLayout>
#include <QWheelEvent>
#include <QtMath>
#include <QPainter>
#include <QResizeEvent>
#include <algorithm>
#include "paint.hpp"

Board::Board() {
    tools=new QWidget(this);
    auto *row=new QHBoxLayout(tools);row->setContentsMargins(0,0,0,0);row->setSpacing(1);
    for(const auto &entry:QList<QPair<QString,double>>{{"＋",2},{"−",.5},{"↺",0}}){
        auto *button=new QToolButton;button->setText(entry.first);button->setAccessibleName(entry.second==2?"放大":entry.second==.5?"缩小":"复位视图");row->addWidget(button);
        connect(button,&QToolButton::clicked,this,[this,factor=entry.second]{magnify(factor,QPointF(width()/2.,height()/2.));});
    }
    tools->adjustSize();setMinimumHeight(176); setMaximumHeight(295);
    setSizePolicy(QSizePolicy::Expanding,QSizePolicy::Expanding);
    setAccessibleName(QStringLiteral("魔方展开图。点面片着色；练习模式点击或横向滑动转层。"));
}
QColor Board::color(QChar face) {
    if(face=='U') return QColor("#f7f4e5");
    if(face=='D') return QColor("#e7c448");
    if(face=='F') return QColor("#3a9d77");
    if(face=='R') return QColor("#dd554c");
    if(face=='L') return QColor("#f29a4e");
    if(face=='B') return QColor("#537fcd");
    return QColor("#aaa");
}
void Board::configure(QString id,const QVariantMap& def) {
    puzzle=id; faces=def["faces"].toStringList(); faceSize=def["size"].toInt();
    palette=def["palette"].toStringList();polygons=def["polygons"].toList();modelFaces=def["touchTurns"].toStringList();zoom=1;offset={};rebuild();update();
}
void Board::showState(QString next) { state=next; update(); }
void Board::resizeEvent(QResizeEvent* e) {
    QWidget::resizeEvent(e);tools->move(std::max(0,width()-tools->width()-3),3);glass={};rebuild();
}
void Board::rebuild() {
    tiles.clear();
    if(faces.isEmpty()) return;
    if(puzzle=="clock" || puzzle=="sq1"){
        const double diameter=std::min(width()/2.-12.,height()-58.);
        const double y=(height()-diameter)/2.+2;
        for(int side=0;side<2;++side){
            const double x=width()*(side+.5)/2.-diameter/2.;
            if(puzzle=="clock"){
                const double cell=diameter/3.;
                for(int i=0;i<9;++i){QPainterPath p;p.addEllipse(QRectF(x+i%3*cell+1,y+i/3*cell+1,cell-2,cell-2));tiles<<p;}
            }else{
                const QRectF ring(x,y,diameter,diameter);
                for(int i=0;i<12;++i){QPainterPath sector;sector.moveTo(ring.center());sector.arcTo(ring,90.-i*30,-30);sector.closeSubpath();tiles<<sector;}
            }
        }
        if(puzzle=="sq1"){QPainterPath mid;mid.addRoundedRect(QRectF(width()/2.-64,height()-24,128,20),3,3);tiles<<mid;}
        return;
    }
    if(!polygons.isEmpty()){
        const double scale=std::min((width()-8.)/800.,(height()-8.)/500.);
        const double dx=(width()-800*scale)/2.,dy=(height()-500*scale)/2.;
        for(const auto &poly:polygons){
            auto p=poly.toList();QPainterPath path;
            for(int i=0;i+1<p.size();i+=2){QPointF point(dx+p[i].toDouble()*scale,dy+p[i+1].toDouble()*scale);if(i)path.lineTo(point);else path.moveTo(point);}
            path.closeSubpath();tiles.append(path);
        }
        return;
    }
    const bool tetra=puzzle=="pyram";
    const double block=std::min((width()-14.)/(tetra?2:4),(height()-14.)/(tetra?2:3));
    if(block<=0) return;
    const double ox=(width()-block*(tetra?2:4))/2., oy=(height()-block*(tetra?2:3))/2.;
    const QMap<QString,QPoint> layout={{"U",{1,0}},{"L",{0,1}},{"F",{1,1}},{"R",{2,1}},{"B",{3,1}},{"D",{1,2}}};
    const int order=qRound(qSqrt(faceSize));
    for (int f=0;f<faces.size();++f) {
        const QPoint slot=tetra?QPoint(f%2,f/2):layout.value(faces[f]);
        const double x=ox+block*slot.x()+2,y=oy+block*slot.y()+2,side=block-4,cell=side/order;
        if(!tetra) {
            for(int i=0;i<faceSize;++i){
                QPainterPath path;
                path.addRoundedRect(QRectF(x+(i%order)*cell+0.7,y+(i/order)*cell+0.7,cell-1.4,cell-1.4),cell*.11,cell*.11);
                tiles.append(path);
            }
        } else {
            const double h=cell*.8660254, y0=y+(side-3*h)/2;
            for(int row=0;row<3;++row)for(int col=0;col<2*row+1;++col){
                const double left=x+side/2.-(row+1)*cell/2.+col*cell/2.;
                const double top=y0+h*row;
                QPainterPath path;
                if(col%2==0){path.moveTo(left+cell/2,top);path.lineTo(left+cell,top+h);path.lineTo(left,top+h);}
                else{path.moveTo(left,top);path.lineTo(left+cell,top);path.lineTo(left+cell/2,top+h);}
                path.closeSubpath();tiles.append(path);
            }
        }
    }
}
void Board::paintEvent(QPaintEvent*) {
    QPainter p(this); p.setRenderHint(QPainter::Antialiasing);
    if(glass.size()!=size() && width()>0 && height()>0) {
        liquidui::Paint source;
        source.begin(width(),height(),1,liquidui::rgb(0xe9f2ed));
        const liquidui::Rect frame{2,2,float(width()-4),float(height()-4)};
        source.gradient(frame,16,125,{{liquidui::rgb(0xd5eae0),0},{liquidui::rgb(0xdde4f4),1}});
        source.glass(frame.inset(3,3),14,liquidui::rgb(0xffffff,.30f));
        glass=QImage(reinterpret_cast<const uchar*>(source.pixels()),width(),height(),QImage::Format_ARGB32).copy();
    }
    p.drawImage(QPoint(0,0),glass);p.translate(offset);p.scale(zoom,zoom);
    if(puzzle=="clock" || puzzle=="sq1"){
        p.setPen(QColor("#142e27"));
        const auto labels=puzzle=="clock"?QStringList{"正面","背面"}:QStringList{"上层 · 正视","下层 · 正视"};
        for(int side=0;side<2;++side)p.drawText(QRectF(side*width()/2.,4,width()/2.,22),Qt::AlignCenter,labels[side]);
        const QString pieces="ABCDEFGHabcdefgh";
        const QList<QColor> sides={QColor("#3186ae"),QColor("#c9574b"),QColor("#3a977b"),QColor("#de8844")};
        for(int i=0;i<tiles.size()&&i<state.size();++i){
            const auto bounds=tiles[i].boundingRect();const int v=state[i].unicode()-65;
            p.setPen(QPen(QColor("#253e35"),1));
            if(puzzle=="clock"){
                p.setBrush(QColor(i<9?"#ecf6f1":"#d9e7ed"));p.drawPath(tiles[i]);auto center=bounds.center();const double radius=bounds.width()/2.;
                for(int tick=0;tick<12;++tick){QLineF mark=QLineF::fromPolar(radius*.8,90.-tick*30);mark.translate(center);const QPointF tip=mark.p2();mark.setLength(radius*.68);p.drawLine(mark.p2(),tip);}
                QLineF hand=QLineF::fromPolar(radius*.67,90.-v*30);hand.translate(center);p.setPen(QPen(QColor("#a53936"),2.4));p.drawLine(hand);
                p.setPen(QColor("#132d26"));QFont f=p.font();f.setPixelSize(std::max(8,int(radius*.43)));p.setFont(f);p.drawText(bounds.adjusted(0,radius*.75,0,0),Qt::AlignCenter,QString::number(v?v:12));
            }else if(i==24){
                p.setBrush(QColor("#b8d5c8"));p.drawPath(tiles[i]);p.drawText(bounds,Qt::AlignCenter,v?"腰层 · 翻转":"腰层 · 正向");
            }else if(v>=0&&v<16){
                p.setBrush(v%8<4?QColor("#f6f5e9"):QColor("#e8c747"));p.drawPath(tiles[i]);
                auto c=tiles[(i/12)*12].elementAt(0);QPointF origin(c.x,c.y);
                const double radius=std::min(width()/2.-12.,height()-58.)/2.;
                const int j=v%4, face=v%8>=4?(3-j+4)%4:j;
                int labelSide=face;
                const int next=(i/12)*12+(i+1)%12;
                if(v<8 && next<state.size()&&state[next]==state[i])labelSide=v<4?(face+3)%4:(face+1)%4;
                const QRectF ring(origin.x()-radius,origin.y()-radius,2*radius,2*radius);
                p.setBrush(Qt::NoBrush);p.setPen(QPen(sides[labelSide],std::max(2.,radius*.077)));
                p.drawArc(ring.adjusted(3,3,-3,-3),int((90.-30*(i%12))*16),-30*16);
                QLineF pos=QLineF::fromPolar(radius*.66,75-30*(i%12));pos.translate(origin);
                p.setPen(QColor("#26382f"));const QPointF at=pos.p2();p.drawText(QRectF(at.x()-10,at.y()-8,20,16),Qt::AlignCenter,pieces.mid(v,1));
            }
        }
        return;
    }
    for(int i=0;i<tiles.size() && i<state.size();++i){
        p.setPen(QPen(QColor("#38433f"),polygons.isEmpty()?.9:.45/zoom)); p.setBrush(palette.isEmpty()?(puzzle=="pyram"&&state[i]=='L'?QColor("#537fcd"):color(state[i])):QColor(palette.value(state[i].unicode()-65)));p.drawPath(tiles[i]);
        if(faceSize>0 && i%faceSize==faceSize/2 && (puzzle=="333" || puzzle=="pyram")){
            p.setPen(QColor("#18231e"));p.drawText(tiles[i].boundingRect(),Qt::AlignCenter,faces.value(i/faceSize));
        }
    }
}
int Board::hit(const QPointF& at) const { const auto p=(at-offset)/zoom;for(int i=0;i<tiles.size();++i)if(tiles[i].contains(p))return i;return -1; }
void Board::mousePressEvent(QMouseEvent* e){start=e->position().toPoint();dragOffset=offset;startIndex=hit(e->position());}
void Board::magnify(double factor,QPointF focus){
    if(factor==0){zoom=1;offset={};}else{
        const double next=std::clamp(zoom*factor,1.,32.);
        offset=next==1?QPointF():focus-(focus-offset)*(next/zoom);zoom=next;
    }
    update();
}
void Board::wheelEvent(QWheelEvent* e){magnify(e->angleDelta().y()>0?1.4:1/1.4,e->position());e->accept();}
void Board::mouseMoveEvent(QMouseEvent* e){
    if(zoom>1 && (e->buttons()&Qt::LeftButton)){offset=dragOffset+e->position()-start;update();}
}
void Board::mouseReleaseEvent(QMouseEvent* e){
    if(zoom>1 && (e->position()-start).manhattanLength()>7){startIndex=-1;return;}
    if(startIndex<0 || startIndex>=tiles.size())return;
    if(selectTile && hit(e->position())==startIndex)selectTile(startIndex);
    else if(turn && puzzle=="clock") {
        const QStringList group={"UL","U","UR","L","ALL","R","DL","D","DR"};
        if(startIndex>=9)turn("y2");turn(group[startIndex%9]+(e->position().x()<start.x()-12?"1-":"1+"));if(startIndex>=9)turn("y2");
    } else if(turn && puzzle=="sq1"){
        if(startIndex==24)turn("/");else turn(startIndex<12?"(1,0)":"(0,1)");
    } else if(turn && puzzle=="pyram") {
        const QStringList vertices={"ULR","URB","UBL","BRL"};
        const int slot=startIndex%9,vertex=slot<=3?(slot==1?1:slot==3?2:0):(slot<=6?1:2);
        QString move(vertices[startIndex/9][vertex]);if(slot==0||slot==4||slot==8)move=move.toLower();
        turn(move+(e->position().x()<start.x()-12?"'":""));
    } else if(turn&&!modelFaces.isEmpty()) {
        const auto m=modelFaces.value(startIndex);if(!m.isEmpty())turn(m+(e->position().x()<start.x()-12?"'":""));
    } else if(turn && faceSize>0) {
        const auto dx=e->position().x()-start.x();
        turn(faces.value(startIndex/faceSize)+(dx<-12?"'":""));
    }
    startIndex=-1;
}
