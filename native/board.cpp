#include "board.hpp"
#include <QMouseEvent>
#include <QMap>
#include <QtMath>
#include <QPainter>
#include <QResizeEvent>
#include <algorithm>
#include "paint.hpp"

Board::Board() {
    setMinimumHeight(176); setMaximumHeight(295);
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
void Board::configure(QString id,QStringList faceNames,int perFace) {
    puzzle=id; faces=faceNames; faceSize=perFace; rebuild(); update();
}
void Board::showState(QString next) { state=next; update(); }
void Board::resizeEvent(QResizeEvent* e) {
    QWidget::resizeEvent(e); glass={}; rebuild();
}
void Board::rebuild() {
    tiles.clear();
    if(faces.isEmpty()) return;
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
    p.drawImage(QPoint(0,0),glass);
    for(int i=0;i<tiles.size() && i<state.size();++i){
        p.setPen(QPen(QColor("#38433f"),.9)); p.setBrush(color(state[i]));p.drawPath(tiles[i]);
        if(faceSize>0 && i%faceSize==faceSize/2 && (puzzle=="333" || puzzle=="pyram")){
            p.setPen(QColor("#18231e"));p.drawText(tiles[i].boundingRect(),Qt::AlignCenter,faces.value(i/faceSize));
        }
    }
}
int Board::hit(const QPointF& p) const { for(int i=0;i<tiles.size();++i)if(tiles[i].contains(p))return i;return -1; }
void Board::mousePressEvent(QMouseEvent* e){start=e->position().toPoint();startIndex=hit(e->position());}
void Board::mouseReleaseEvent(QMouseEvent* e){
    if(startIndex<0 || startIndex>=tiles.size()||faceSize<=0)return;
    if(selectTile && hit(e->position())==startIndex)selectTile(startIndex);
    else if(turn && puzzle!="pyram") {
        const auto dx=e->position().x()-start.x();
        turn(faces.value(startIndex/faceSize)+(dx<-12?"'":""));
    }
    startIndex=-1;
}
