#include "board.hpp"
#include <QMouseEvent>
#include <QMap>
#include <QVector3D>
#include <QLineF>
#include <cmath>
#include <QPainterPath>
#include <QVBoxLayout>
#include <QHBoxLayout>
#include <QWheelEvent>
#include <QtMath>
#include <QPainter>
#include <QQuaternion>
#include <QResizeEvent>
#include <QTouchEvent>
#include <QVariantAnimation>
#include <algorithm>
#include <deque>
#include "widgets/MdButton.h"

namespace {
struct Surface {
    int index;
    QList<QVector3D> points;
    QVector3D normal;
    QVector3D center;
    QVector3D anchor;
};

QVector3D vector(const QVariantList &v, int i = 0) {
    return {v.value(i).toFloat(), v.value(i+1).toFloat(), v.value(i+2).toFloat()};
}

Surface surface(int index, const QVariantList &coordinates, QVector3D normal) {
    Surface item{index, {}, normal, {}, {}};
    for (int i = 0; i + 2 < coordinates.size(); i += 3) {
        item.points << vector(coordinates, i);
        item.center += item.points.back();
    }
    if (!item.points.isEmpty()) item.center /= item.points.size();
    item.anchor=item.center;
    return item;
}

QList<Surface> readMesh(const QVariantMap &scene) {
    const auto coordinates=scene["polygons"].toList(), normals=scene["normals"].toList();
    const auto indices=scene["faceOf"].toList(), anchors=scene["anchors"].toList();
    QList<Surface> mesh; mesh.reserve(coordinates.size());
    for (int i=0; i<coordinates.size(); ++i){
        auto tile=surface(i,coordinates[i].toList(),vector(normals.value(indices.value(i).toInt()).toList()));
        if(i<anchors.size())tile.anchor=vector(anchors[i].toList());
        mesh<<std::move(tile);
    }
    return mesh;
}

// Face-sized illustrations use the same 300-by-300 source coordinates as the
// Web puzzle. Each moving tile takes the appropriate one-ninth crop.
const QList<QPainterPath>& pictureArt(){
    static const QList<QPainterPath> paths=[]{
        QList<QPainterPath> v(6);
        auto line=[](QPainterPath &p,std::initializer_list<QPointF> points){
            auto it=points.begin();p.moveTo(*it++);while(it!=points.end())p.lineTo(*it++);
        };
        line(v[0],{{0,76},{64,10},{100,48},{146,0},{240,92},{300,28}});
        line(v[0],{{0,221},{96,114},{152,173},{202,118},{300,213}});
        line(v[1],{{-20,255},{80,155},{130,205},{235,100},{271,136},{325,82}});
        line(v[1],{{-20,168},{100,48},{157,105},{260,2}});
        v[2].moveTo(-5,240);v[2].quadTo(65,166,130,222);v[2].quadTo(195,278,310,159);
        v[2].moveTo(-10,179);v[2].quadTo(85,54,160,129);v[2].quadTo(235,204,312,44);
        line(v[3],{{-10,220},{99,88},{153,160},{204,77},{315,205}});
        line(v[3],{{0,273},{86,186},{144,236},{228,155},{309,236}});
        v[4].moveTo(-4,247);v[4].cubicTo(79,247,143,147,154,41);
        v[4].cubicTo(251,87,211,181,147,193);v[4].quadTo(85,219,-4,247);
        v[4].moveTo(28,129);v[4].cubicTo(67,138,104,110,129,70);
        v[5].moveTo(-5,186);v[5].quadTo(74,93,136,168);v[5].quadTo(198,243,304,89);
        v[5].moveTo(-5,241);v[5].quadTo(84,145,162,220);v[5].quadTo(240,295,310,158);
        line(v[5],{{19,62},{59,22},{105,62}});return v;
    }();
    return paths;
}

void drawPicture(QPainter &p, const QPainterPath &clip, const QTransform &basis, int value) {
    if (value < 0) return;
    const int home = value/4;
    p.save();
    p.setClipPath(clip,Qt::IntersectClip);
    p.setWorldTransform(basis, true);
    p.translate(50,50); p.rotate(90*(value%4)); p.translate(-50,-50);
    p.save();
    p.translate(-100*(home%3),-100*((home%9)/3));
    p.setBrush(Qt::NoBrush);
    p.setPen(QPen(QColor(23,41,46,137),11,Qt::SolidLine,Qt::RoundCap,Qt::RoundJoin));
    p.drawPath(pictureArt().at(home/9));
    p.setPen(QPen(QColor(255,255,255,163),3));
    p.drawPath(pictureArt().at(home/9));
    p.restore();
    p.setPen(QPen(QColor("#15292a"),5,Qt::SolidLine,Qt::RoundCap,Qt::RoundJoin));
    p.drawLine(QPointF(50,74),QPointF(50,27));
    p.drawPolyline(QPolygonF(QList<QPointF>{QPointF(34,43),QPointF(50,27),QPointF(66,43)}));
    p.restore();
}
}

class Board::Diagram final : public QWidget {
    Board &board;
    QString puzzle, state;
    QStringList faces;
    std::function<QVariantList(const QString&)> loadPictureTiles;
    std::function<QVariantMap(const QString&, const QVariantMap&)> loadMirror;
    int faceSize=9;
    QList<QPainterPath> tiles;
    QVariantList polygons, pictureTiles;
    QStringList palette;
    QStringList modelFaces;
    QVariantMap dimensions;
    QList<Surface> mesh, mirror;
    QList<QPair<int, QPainterPath>> surfaceHits;
    double yaw=.57, pitch=.36, startYaw=.57, startPitch=.36;
    struct Turn {QString next; QVariantMap motion;};
    std::deque<Turn> pending;
    Turn current;
    QVariantAnimation animation;
    double fraction=0;
    double zoom=1;
    QPointF offset, dragOffset;
    QPoint start;
    int startIndex=-1;
    bool usesScene() const { return !board.selectTile && !mesh.isEmpty(); }
    void rebuild();
    void prepareState(QString next);
    void nextAnimation();
    void drawScene(QPainter &p);
    int hit(const QPointF &p) const;
    void press(QPointF point);
    void drag(QPointF point);
    void release(QPointF point);
protected:
    bool event(QEvent *event) override;
    void paintEvent(QPaintEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void wheelEvent(QWheelEvent *) override;
    void resizeEvent(QResizeEvent *) override;
public:
    Diagram(Board &owner, std::function<QVariantList(const QString&)> reader,
            std::function<QVariantMap(const QString&, const QVariantMap&)> mirrorReader)
        : QWidget(&owner), board(owner), loadPictureTiles(std::move(reader)), loadMirror(std::move(mirrorReader)) {
        setAttribute(Qt::WA_AcceptTouchEvents);
        animation.setStartValue(0.);
        animation.setEndValue(1.);
        animation.setEasingCurve(QEasingCurve::InOutCubic);
        connect(&animation,&QVariantAnimation::valueChanged,this,[this](const QVariant &value) {fraction=value.toDouble(); update();});
        connect(&animation,&QVariantAnimation::finished,this,[this] {
            prepareState(std::move(current.next));
            current={}; fraction=0;
            nextAnimation();
        });
    }
    void magnify(double factor, QPointF focus);
    void configure(QString id, const QVariantMap& definition);
    void showState(QString next, const QVariantMap &motion);
    static QColor color(QChar face);
};

Board::Board(std::function<QVariantList(const QString&)> reader, std::function<QVariantMap(const QString&, const QVariantMap&)> mirrorReader)
    : diagram(new Diagram(*this, std::move(reader), std::move(mirrorReader))) {
    auto *layout = new QVBoxLayout(this);
    layout->setContentsMargins(8, 8, 8, 6);
    layout->setSpacing(2);
    diagram->setMinimumHeight(205);
    diagram->setAccessibleName(QStringLiteral("魔方画板"));
    layout->addWidget(diagram, 1);

    auto *actions = new QHBoxLayout;
    actions->setSpacing(4);
    actions->addStretch();
    const auto addZoom = [this, actions](const QString &label, double factor) {
        auto *button = new md::MdButton(label, this);
        button->setVariant(md::ButtonVariant::Tonal);
        button->setButtonSize(md::ButtonSize::Small);
        actions->addWidget(button);
        connect(button, &QAbstractButton::clicked, this, [this, factor] {
            diagram->magnify(factor, diagram->rect().center());
        });
    };
    addZoom(QStringLiteral("放大"), 2);
    addZoom(QStringLiteral("缩小"), 0.5);
    addZoom(QStringLiteral("复位视图"), 0);
    layout->addLayout(actions);
    setMaximumHeight(372);
    setSizePolicy(QSizePolicy::Expanding, QSizePolicy::Expanding);
}

void Board::configure(QString id, const QVariantMap &definition) {
    diagram->configure(std::move(id), definition);
}

void Board::showState(QString next, const QVariantMap &motion) {
    diagram->showState(std::move(next), motion);
}

QColor Board::Diagram::color(QChar face) {
    if(face=='U') return QColor("#f7f4e5");
    if(face=='D') return QColor("#e7c448");
    if(face=='F') return QColor("#3a9d77");
    if(face=='R') return QColor("#dd554c");
    if(face=='L') return QColor("#f29a4e");
    if(face=='B') return QColor("#537fcd");
    return QColor("#aaa");
}
void Board::Diagram::configure(QString id,const QVariantMap& def) {
    animation.stop(); pending.clear(); current={}; fraction=0; surfaceHits.clear();
    puzzle=id; faces=def["faces"].toStringList(); faceSize=def["size"].toInt();
    dimensions=def["dimensions"].toMap();palette=def["palette"].toStringList();polygons=def["polygons"].toList();
    const auto scene=def["scene"].toMap();
    modelFaces=scene["touch"].toStringList();
    mesh=readMesh(scene); mirror.clear();
    zoom=1; offset={}; yaw=.57; pitch=.36;
    setAccessibleName(usesScene() ? "立体魔方。拖动查看各面，点按可见面片转层。" : "魔方面片。点按录入或操作。");
    rebuild(); update();
}
void Board::Diagram::prepareState(QString next) {
    state=std::move(next);
    if(puzzle=="mirror"){
        if(usesScene()&&state.size()==54)mirror=readMesh(loadMirror(state,dimensions));
        else rebuild();
    }
    pictureTiles=puzzle=="picture"&&state.size()==60?loadPictureTiles(state):QVariantList{};
    update();
}

void Board::Diagram::showState(QString next, const QVariantMap &motion) {
    if (motion.isEmpty() || state.isEmpty() || !isVisible()) {
        animation.stop(); pending.clear(); current={}; fraction=0;
        prepareState(std::move(next));
    } else {
        pending.push_back({std::move(next), motion});
        if (animation.state()!=QAbstractAnimation::Running) nextAnimation();
    }
}

void Board::Diagram::nextAnimation() {
    if (pending.empty()) return;
    current=std::move(pending.front()); pending.pop_front();
    const int duration=current.motion.value("flip").toBool()?310:235;
    animation.setDuration(std::max(80,int(duration/(1.+pending.size()*.33))));
    animation.start();
}
void Board::Diagram::resizeEvent(QResizeEvent* e) {
    QWidget::resizeEvent(e);
    rebuild();
}
void Board::Diagram::rebuild() {
    tiles.clear();
    if(faces.isEmpty() || usesScene()) return;
    if(puzzle=="gearshift"){
        const double sz=std::min((width()-12.)/4.,(height()-30.)/2.);const double ox=(width()-sz*4)/2,oy=(height()-sz*2)/2;
        for(int n=0;n<8;++n){QPainterPath p;p.addEllipse(QRectF(ox+n%4*sz+2,oy+n/4*sz+2,sz-4,sz-4));tiles<<p;}return;
    }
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
    if(puzzle=="mirror"&&state.size()==54){
        const QVector3D ns[]={{0,1,0},{1,0,0},{0,0,1},{0,-1,0},{-1,0,0},{0,0,-1}};
        const QVector3D rs[]={{1,0,0},{0,0,-1},{1,0,0},{1,0,0},{0,0,1},{-1,0,0}};
        const QVector3D ds[]={{0,0,1},{0,-1,0},{0,-1,0},{0,0,-1},{0,-1,0},{0,-1,0}};
        const int defaults[]={9,12,15,27,24,21};const QString codes="URFDLB";
        const double middle=dimensions.value("center",18).toDouble();double maxDim=middle;
        for(int f=0;f<6;++f)maxDim=std::max(maxDim,dimensions.value(codes.mid(f,1),defaults[f]).toDouble());
        const double unit=(block-4)/(1.+2*maxDim/middle);
        for(int f=0;f<6;++f)for(int i=0;i<9;++i){
            const int col=i%3-1,row=i/3-1;const auto q=ns[f]+rs[f]*col+ds[f]*row;
            auto span=[&](QVector3D dir,int sign){
                if(!sign)return QPair<double,double>(-.5,.5);
                int n=0;while(n<6&&ns[n]!=dir*sign)++n;
                const int ix=n*9+3*(qRound(QVector3D::dotProduct(q,ds[n]))+1)+qRound(QVector3D::dotProduct(q,rs[n]))+1;
                int origin=codes.indexOf(state[ix]);if(origin<0)origin=n;
                const double extent=dimensions.value(codes.mid(origin,1),defaults[origin]).toDouble()/middle;
                return sign<0?QPair<double,double>(-.5-extent,-.5):QPair<double,double>(.5,.5+extent);
            };
            const auto x=span(rs[f],col), y=span(ds[f],row);const QPoint slot=layout.value(codes.mid(f,1));
            QPainterPath p;p.addRoundedRect(QRectF(ox+block*(slot.x()+.5)+unit*x.first+.4,oy+block*(slot.y()+.5)+unit*y.first+.4,unit*(x.second-x.first)-.8,unit*(y.second-y.first)-.8),1.5,1.5);tiles<<p;
        }
        return;
    }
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
void Board::Diagram::drawScene(QPainter &p) {
    const double cy=std::cos(yaw), sy=std::sin(yaw), cp=std::cos(pitch), sp=std::sin(pitch);
    const QVector3D right(cy,0,-sy), down(sy*sp,-cp,cy*sp), camera(sy*cp,sp,cy*cp);
    const QVector3D axis=vector(current.motion.value("axis").toList());
    const double low=current.motion.value("low").toDouble(),high=current.motion.value("high").toDouble();
    const bool turning=!axis.isNull() && fraction>0;
    const auto rotation=QQuaternion::fromAxisAndAngle(axis,qRadiansToDegrees(current.motion.value("angle").toDouble()*fraction));
    const double scale=std::min(width(),height())*.47;
    const QPointF origin(width()/2.,height()/2.);
    struct Projected { int id; QPolygonF polygon; float facing, depth; };
    QList<Projected> painted; painted.reserve(mesh.size()/2+4);
    const auto dot=QVector3D::dotProduct;
    const auto project=[&](const Surface &tile, bool moves) {
        const auto transform=[&](const QVector3D &v){ return moves?rotation.rotatedVector(v):v; };
        const float facing=dot(transform(tile.normal),camera);
        if (facing<=.001) return;
        QPolygonF polygon; polygon.reserve(tile.points.size());
        for(const auto &point:tile.points){
            const auto q=transform(point);
            polygon<<origin+QPointF(dot(q,right),dot(q,down))*scale;
        }
        painted.push_back({tile.index,std::move(polygon),facing,dot(transform(tile.center),camera)});
    };
    for(const auto &tile:mirror.isEmpty()?mesh:mirror){
        const float axial=dot(tile.anchor,axis);
        project(tile,turning && axial>=low && axial<=high);
    }
    const auto cuts=current.motion.value("cuts").toList();
    for(int i=0; turning && mirror.isEmpty() && i<cuts.size(); ++i){
        const auto coordinates=cuts[i].toList();
        if(coordinates.isEmpty())continue;
        Surface cap=surface(-1,coordinates,i?-axis:axis);
        project(cap,false); cap.normal=-cap.normal; project(cap,true);
    }
    std::stable_sort(painted.begin(),painted.end(),[](const Projected &a,const Projected &b){return a.depth<b.depth;});
    surfaceHits.clear();
    const double outline=mesh.size()>2100?.55:mesh.size()>250?.85:1.65;
    const QPen edge(QColor("#24292d"),outline/zoom,Qt::SolidLine,Qt::RoundCap,Qt::RoundJoin);
    QList<QColor> shades;
    for(const auto &name:palette) shades << QColor(name);
    QStringList marks;
    if(puzzle=="band222"&&state.size()==24){
        marks=QStringList(24,QString());const int corners[8][3]={{3,4,9},{2,8,17},{0,16,21},{1,20,5},{13,11,6},{12,19,10},{14,23,18},{15,7,22}};
        for(const auto &slot:corners){QString code;for(int i:slot)code+=state[i];std::sort(code.begin(),code.end());
            const QString mark=(code=="DFL"||code=="BDL")?"A":(code=="BRU"||code=="BDR")?"B":"";
            for(int i:slot)marks[i]=mark;}
    }
    for(const auto &item:painted){
        const int i=item.id;
        if(i<0 || (!mirror.isEmpty() && i>=54)){
            p.setPen(Qt::NoPen); p.setBrush(QColor(i<0?"#272d31":"#777e86")); p.drawConvexPolygon(item.polygon); continue;
        }
        if(i>=state.size())continue;
        QColor fill;
        if(puzzle=="mirror")fill=QColor("#c6cfd5");
        else if(!shades.isEmpty())fill=shades.value(state[i].unicode()-65,QColor("#aaa"));
        else fill=puzzle=="pyram"&&state[i]=='L'?QColor("#537fcd"):color(state[i]);
        p.setPen(edge);
        p.setBrush(fill.darker(100+qRound(25*(1-item.facing))));
        p.drawConvexPolygon(item.polygon);
        const bool picture=puzzle=="picture" && i<pictureTiles.size() && item.polygon.size()==4;
        if ((!turning && board.turn) || picture) {
            QPainterPath clip; clip.addPolygon(item.polygon); clip.closeSubpath();
            if(!turning && board.turn)surfaceHits << qMakePair(i,clip);
            if(picture){
                const auto a=item.polygon[0], b=(item.polygon[1]-a)/100., d=(item.polygon[3]-a)/100.;
                drawPicture(p,clip,QTransform(b.x(),b.y(),d.x(),d.y(),a.x(),a.y()),pictureTiles[i].toInt());
            }
        }
        if(!marks.value(i).isEmpty() || puzzle=="mirror"){
            p.setPen(QColor("#263238"));
            const QString label=puzzle=="mirror"? dimensions.value(state.mid(i,1)).toString():marks[i];
            p.drawText(item.polygon.boundingRect(),Qt::AlignCenter,label);
        }
    }
}

void Board::Diagram::paintEvent(QPaintEvent*) {
    QPainter p(this); p.setRenderHint(QPainter::Antialiasing);
    p.translate(offset);p.scale(zoom,zoom);
    if(usesScene()){drawScene(p);return;}
    const auto deltas=current.motion.value("deltas").toList();
    const bool flip=current.motion.value("flip").toBool();
    const auto &visible=flip&&fraction>=.5?current.next:state;
    const double flipWidth=std::abs(std::cos(M_PI*fraction));
    if(puzzle=="gearshift"){
        const QStringList corner={"URF","UFL","ULB","UBR","DFR","DLF","DBL","DRB"};const int count[]={8,5,8,5,5,8,5,8};
        for(int n=0;n<tiles.size()&&n<state.size();++n){const QRectF r=tiles[n].boundingRect();const auto c=r.center();const double rad=r.width()/2;
            const double tooth=state[n].digitValue()+deltas.value(n).toDouble()*fraction;
            QPolygonF gear;for(int i=0;i<count[n]*4;i++){auto l=QLineF::fromPolar(rad*(i%4==1||i%4==2?.99:.8),90.-360.*(double(i)/4+tooth)/count[n]);l.translate(c);gear<<l.p2();}
            p.setPen(QPen(QColor("#30483e"),1));p.setBrush(QColor(n%2?"#cadce9":"#e4d9b9"));p.drawPolygon(gear);
            QLineF mark=QLineF::fromPolar(rad*.67,90.-360.*tooth/count[n]);mark.translate(c);p.setPen(QPen(QColor("#a13f39"),2));p.drawLine(mark);
            p.setPen(QColor("#152d24"));p.drawText(r.adjusted(0,rad*.5,0,0),Qt::AlignCenter,corner[n]+" · "+state.mid(n,1));}
        return;
    }
    if(puzzle=="mirror"){
        const QString keys="URFDLB";const int defaults[]={9,12,15,27,24,21};
        for(int i=0;i<tiles.size()&&i<state.size();++i){const auto b=tiles[i].boundingRect();const int rank=std::max(0,int(keys.indexOf(state[i])));
            QLinearGradient metal(b.topLeft(),b.bottomRight());metal.setColorAt(0,QColor("#f3f4f5"));metal.setColorAt(.35,QColor("#c0c5c9"));metal.setColorAt(1,QColor("#889198"));p.setBrush(metal);p.setPen(QPen(QColor("#41494e"),.8));p.drawPath(tiles[i]);
            if(b.width()*zoom>11&&b.height()*zoom>10){QFont f=p.font();f.setPixelSize(std::max(5,int(std::min(10.,std::min(b.width()*.48,b.height()*.6)))));p.setFont(f);p.setPen(QColor("#253037"));p.drawText(b,Qt::AlignCenter,dimensions.value(keys.mid(rank,1),defaults[rank]).toString());}
        }return;
    }
    if(puzzle=="clock" || puzzle=="sq1"){
        p.setPen(QColor("#142e27"));
        const auto labels=puzzle=="clock"?QStringList{"正面","背面"}:QStringList{"上层 · 正视","下层 · 正视"};
        for(int side=0;side<2;++side)p.drawText(QRectF(side*width()/2.,4,width()/2.,22),Qt::AlignCenter,labels[side]);
        const QString pieces="ABCDEFGHabcdefgh";
        const QList<QColor> sides={QColor("#3186ae"),QColor("#c9574b"),QColor("#3a977b"),QColor("#de8844")};
        for(int i=0;i<tiles.size()&&i<visible.size();++i){
            const auto bounds=tiles[i].boundingRect();const int v=visible[i].unicode()-65;
            p.save();
            p.setPen(QPen(QColor("#253e35"),1));
            if(puzzle=="clock"){
                if(flip){const double x=width()*(i<9?.25:.75);p.translate(x,0);p.scale(flipWidth,1);p.translate(-x,0);}
                p.setBrush(QColor(i<9?"#ecf6f1":"#d9e7ed"));p.drawPath(tiles[i]);auto center=bounds.center();const double radius=bounds.width()/2.;
                for(int tick=0;tick<12;++tick){QLineF mark=QLineF::fromPolar(radius*.8,90.-tick*30);mark.translate(center);const QPointF tip=mark.p2();mark.setLength(radius*.68);p.drawLine(mark.p2(),tip);}
                QLineF hand=QLineF::fromPolar(radius*.67,90.-(v+deltas.value(i).toDouble()*fraction)*30);hand.translate(center);p.setPen(QPen(QColor("#a53936"),2.4));p.drawLine(hand);
                p.setPen(QColor("#132d26"));QFont f=p.font();f.setPixelSize(std::max(8,int(radius*.43)));p.setFont(f);p.drawText(bounds.adjusted(0,radius*.75,0,0),Qt::AlignCenter,QString::number(v?v:12));
            }else if(i==24){
                p.setBrush(QColor("#b8d5c8"));p.drawPath(tiles[i]);p.drawText(bounds,Qt::AlignCenter,v?"腰层 · 翻转":"腰层 · 正向");
            }else if(v>=0&&v<16){
                auto c=tiles[(i/12)*12].elementAt(0);QPointF origin(c.x,c.y);
                p.translate(origin);
                if(flip && (i<12?i%12>=6:i%12<6))p.scale(flipWidth,1);
                p.rotate(30*deltas.value(i/12).toDouble()*fraction);
                p.translate(-origin);
                p.setBrush(v%8<4?QColor("#f6f5e9"):QColor("#e8c747"));p.drawPath(tiles[i]);
                const double radius=std::min(width()/2.-12.,height()-58.)/2.;
                const int j=v%4, face=v%8>=4?(3-j+4)%4:j;
                int labelSide=face;
                const int next=(i/12)*12+(i+1)%12;
                if(v<8 && next<visible.size()&&visible[next]==visible[i])labelSide=v<4?(face+3)%4:(face+1)%4;
                const QRectF ring(origin.x()-radius,origin.y()-radius,2*radius,2*radius);
                p.setBrush(Qt::NoBrush);p.setPen(QPen(sides[labelSide],std::max(2.,radius*.077)));
                p.drawArc(ring.adjusted(3,3,-3,-3),int((90.-30*(i%12))*16),-30*16);
                QLineF pos=QLineF::fromPolar(radius*.66,75-30*(i%12));pos.translate(origin);
                p.setPen(QColor("#26382f"));const QPointF at=pos.p2();p.drawText(QRectF(at.x()-10,at.y()-8,20,16),Qt::AlignCenter,pieces.mid(v,1));
            }
            p.restore();
        }
        return;
    }
    QStringList bandMarks;
    if(puzzle=="band222"&&state.size()==24){
        bandMarks=QStringList(24,QString());const int corners[8][3]={{3,4,9},{2,8,17},{0,16,21},{1,20,5},{13,11,6},{12,19,10},{14,23,18},{15,7,22}};
        for(const auto &slot:corners){QString c;for(int s:slot)c+=state[s];std::sort(c.begin(),c.end());
            const QString mark=(c=="DFL"||c=="BDL")?"A":(c=="BRU"||c=="BDR")?"B":"";
            for(int s:slot)bandMarks[s]=mark;}
    }
    for(int i=0;i<tiles.size() && i<state.size();++i){
        p.setPen(QPen(QColor("#38433f"),polygons.isEmpty()?.9:.45/zoom)); p.setBrush(palette.isEmpty()?(puzzle=="pyram"&&state[i]=='L'?QColor("#537fcd"):color(state[i])):QColor(palette.value(state[i].unicode()-65)));p.drawPath(tiles[i]);
        if (puzzle=="picture" && i<pictureTiles.size() && pictureTiles[i].toInt()>=0) {
            const auto rect=tiles[i].boundingRect();
            const double unit=std::min(rect.width(),rect.height());
            drawPicture(p,tiles[i],QTransform(unit/100.,0,0,unit/100.,rect.left(),rect.top()),pictureTiles[i].toInt());
        }
        if(!bandMarks.value(i).isEmpty()){
            p.setPen(QColor("#122f27"));p.drawText(tiles[i].boundingRect(),Qt::AlignCenter,bandMarks[i]);
        }
        if(faceSize>0 && i%faceSize==faceSize/2 && (puzzle=="333" || puzzle=="pyram")){
            p.setPen(QColor("#18231e"));p.drawText(tiles[i].boundingRect(),Qt::AlignCenter,faces.value(i/faceSize));
        }
    }
}
int Board::Diagram::hit(const QPointF& at) const {
    const auto p=(at-offset)/zoom;
    if(usesScene()){
        for(auto it=surfaceHits.crbegin();it!=surfaceHits.crend();++it)if(it->second.contains(p))return it->first;
    }else{
        for(int i=0;i<tiles.size();++i)if(tiles[i].contains(p))return i;
    }
    return -1;
}
bool Board::Diagram::event(QEvent *event) {
    switch(event->type()){
    case QEvent::TouchBegin:
    case QEvent::TouchUpdate:
    case QEvent::TouchEnd: {
        const auto *touch=static_cast<QTouchEvent*>(event);
        if(touch->points().isEmpty())break;
        const auto position=touch->points().first().position();
        if(event->type()==QEvent::TouchBegin)press(position);
        else if(event->type()==QEvent::TouchUpdate)drag(position);
        else release(position);
        event->accept();
        return true;
    }
    case QEvent::TouchCancel: startIndex=-1;event->accept();return true;
    default: break;
    }
    return QWidget::event(event);
}
void Board::Diagram::press(QPointF point){start=point.toPoint();dragOffset=offset;startIndex=hit(point);startYaw=yaw;startPitch=pitch;}
void Board::Diagram::mousePressEvent(QMouseEvent* e){if(e->button()==Qt::LeftButton)press(e->position());}
void Board::Diagram::magnify(double factor,QPointF focus){
    if(factor==0){zoom=1;offset={};yaw=.57;pitch=.36;}else{
        const double next=std::clamp(zoom*factor,usesScene()?.72:1.,usesScene()?3.:32.);
        offset=next==1?QPointF():focus-(focus-offset)*(next/zoom);zoom=next;
    }
    update();
}
void Board::Diagram::wheelEvent(QWheelEvent* e){magnify(e->angleDelta().y()>0?1.4:1/1.4,e->position());e->accept();}
void Board::Diagram::mouseMoveEvent(QMouseEvent* e){
    if(e->buttons()&Qt::LeftButton)drag(e->position());
}
void Board::Diagram::drag(QPointF point){
    const auto travel=point-start;
    if(travel.manhattanLength()<6)return;
    if(usesScene()){
        yaw=startYaw-travel.x()*.011;pitch=std::clamp(startPitch+travel.y()*.011,-1.53,1.53);update();
    }else if(zoom>1){offset=dragOffset+travel;update();}
}
void Board::Diagram::mouseReleaseEvent(QMouseEvent* e){if(e->button()==Qt::LeftButton)release(e->position());}
void Board::Diagram::release(QPointF point){
    const auto &selectTile = board.selectTile;
    const auto &turn = board.turn;
    if((usesScene()||zoom>1) && (point-start).manhattanLength()>7){startIndex=-1;return;}
    if(usesScene()){
        const auto move=modelFaces.value(startIndex);startIndex=-1;
        if(turn && !move.isEmpty() && current.motion.isEmpty())turn(move);
        return;
    }
    if(startIndex<0 || startIndex>=tiles.size())return;
    if(selectTile && hit(point)==startIndex)selectTile(startIndex);
    else if(selectTile)return;
    else if(turn && puzzle=="gearshift"){
        const QStringList corner={"URF","UFL","ULB","UBR","DFR","DLF","DBL","DRB"};
        turn(corner[startIndex].left(1)+(point.x()<start.x()-12?"'":""));
    }else if(turn && puzzle=="clock") {
        const QStringList group={"UL","U","UR","L","ALL","R","DL","D","DR"};
        if(startIndex>=9)turn("y2");turn(group[startIndex%9]+(point.x()<start.x()-12?"1-":"1+"));if(startIndex>=9)turn("y2");
    } else if(turn && puzzle=="sq1"){
        if(startIndex==24)turn("/");else turn(startIndex<12?"(1,0)":"(0,1)");
    } else if(turn && puzzle=="pyram") {
        const QStringList vertices={"ULR","URB","UBL","BRL"};
        const int slot=startIndex%9,vertex=slot<=3?(slot==1?1:slot==3?2:0):(slot<=6?1:2);
        QString move(vertices[startIndex/9][vertex]);if(slot==0||slot==4||slot==8)move=move.toLower();
        turn(move+(point.x()<start.x()-12?"'":""));
    } else if(turn && faceSize>0) {
        const auto dx=point.x()-start.x();
        turn(faces.value(startIndex/faceSize)+(dx<-12?"'":""));
    }
    startIndex=-1;
}
