#include "board.hpp"
#include <QHBoxLayout>
#include <QKeyEvent>
#include <QLineF>
#include <QMouseEvent>
#include <QPainter>
#include <QPainterPath>
#include <QQuaternion>
#include <QTouchEvent>
#include <QVariantAnimation>
#include <QVector3D>
#include <QVBoxLayout>
#include <QWheelEvent>
#include <QtMath>
#include <algorithm>
#include <array>
#include <deque>
#include <limits>
#include <optional>
#include "widgets/MdButton.h"

namespace {
constexpr double Lens = 3.15;
constexpr double Inset = .86;
constexpr auto dot = QVector3D::dotProduct;

struct Surface {
    int index=-1, pick=-1, group=-1;
    QList<QVector3D> points;
    QVector3D normal, center, anchor;
    QColor fill;
    QString move, label;
};

QVector3D vector(const QVariantList &v, int i = 0) {
    return {v.value(i).toFloat(), v.value(i+1).toFloat(), v.value(i+2).toFloat()};
}

Surface surface(int index, const QVariantList &coordinates, QVector3D normal) {
    Surface item;
    item.index=index; item.pick=index; item.normal=normal;
    for (int i=0; i+2<coordinates.size(); i+=3) {
        item.points << vector(coordinates,i);
        item.center += item.points.back();
    }
    if (!item.points.isEmpty()) item.center /= item.points.size();
    item.anchor=item.center;
    return item;
}

struct Drive {
    QVector3D axis, pivot, drift;
    double angle;
    int phase;
};

struct Rigid {
    QQuaternion rotation;
    QVector3D pivot, offset;

    QVector3D point(const QVector3D &v) const { return rotation.rotatedVector(v-pivot)+pivot+offset; }
    QVector3D normal(const QVector3D &v) const { return rotation.rotatedVector(v); }
};

struct Mesh {
    QList<Surface> surfaces;
    QList<QVector3D> normals;
    QList<Drive> drives;
    bool isMechanism=false, hasAnchors=false;
    qsizetype plates=0;
};

Mesh readMesh(const QVariantMap &data) {
    Mesh mesh;
    const auto coordinates=data["polygons"].toList(), indices=data["faceOf"].toList(), anchors=data["anchors"].toList();
    const auto picks=data["picks"].toList(), fills=data["fills"].toList(), groups=data["groups"].toList();
    const auto moves=data["touch"].toStringList(), labels=data["tags"].toStringList();
    const auto walls=data["supports"].toList();
    mesh.isMechanism=data.contains("kind");
    mesh.hasAnchors=!anchors.isEmpty();
    mesh.plates=coordinates.size();
    for(const auto &normal:data["normals"].toList())mesh.normals << vector(normal.toList());
    mesh.surfaces.reserve(coordinates.size()+walls.size());
    for(int i=0;i<coordinates.size();++i){
        auto tile=surface(i,coordinates[i].toList(),mesh.normals.value(indices.value(i).toInt()));
        if(i<anchors.size())tile.anchor=vector(anchors[i].toList());
        if(i<picks.size())tile.pick=picks[i].toInt();
        if(i<groups.size())tile.group=groups[i].toInt();
        tile.fill=QColor(fills.value(i).toString());
        tile.move=moves.value(i);
        tile.label=labels.value(i);
        mesh.surfaces<<std::move(tile);
    }
    for(const auto &variant:walls){
        const auto wall=variant.toMap();
        auto tile=surface(-1,wall["points"].toList(),vector(wall["normal"].toList()));
        tile.anchor=mesh.surfaces[wall["slot"].toInt()].anchor;
        tile.fill=QColor("#293849");
        mesh.surfaces<<std::move(tile);
    }
    for(const auto &item:data["transforms"].toList()){
        const auto drive=item.toMap();
        mesh.drives.push_back({vector(drive["axis"].toList()),vector(drive["pivot"].toList()),vector(drive["drift"].toList()),
                               drive["angle"].toDouble(),drive["phase"].toInt()});
    }
    return mesh;
}

QColor color(QChar face, bool pyramid) {
    switch(face.unicode()){
    case 'U':return QColor("#f7f4e5");
    case 'D':return QColor("#e7c448");
    case 'F':return QColor("#3a9d77");
    case 'R':return QColor("#dd554c");
    case 'L':return QColor(pyramid?"#537fcd":"#f29a4e");
    case 'B':return QColor("#537fcd");
    default:return QColor("#bfc9d0");
    }
}

QColor lit(QColor color, float light) {
    const auto channel=[light](float value){return std::min(1.f,value*light);};
    return QColor::fromRgbF(channel(color.redF()),channel(color.greenF()),channel(color.blueF()));
}

struct Projection {
    const Surface *tile;
    QPolygonF outline;
    QPointF center;
    float light,depth;
    double distance,camera,across,down;
    double ray(QPointF sample,QPointF origin,double scale) const {
        const auto p=(sample-origin)/scale;
        return distance/(camera-p.x()*across-p.y()*down);
    }
};

std::optional<QPointF> overlap(const QPolygonF &a,const QPolygonF &b,QPointF middle) {
    const auto inside=[](const QPolygonF &p,QPointF point){return p.containsPoint(point,Qt::OddEvenFill);};
    if(inside(a,middle)&&inside(b,middle))return middle;
    for(const auto &p:a)if(inside(b,p))return p;
    for(const auto &p:b)if(inside(a,p))return p;
    const auto cross=[](QPointF u,QPointF v){return u.x()*v.y()-u.y()*v.x();};
    for(int i=0;i<a.size();++i){
        const auto p=a[i],dx=a[(i+1)%a.size()]-p;
        for(int j=0;j<b.size();++j){
            const auto q=b[j],dy=b[(j+1)%b.size()]-q;
            const double denom=cross(dx,dy);
            if(std::abs(denom)<1e-9)continue;
            const auto s=cross(q-p,dy)/denom,t=cross(q-p,dx)/denom;
            if(s>1e-6&&s<1-1e-6&&t>1e-6&&t<1-1e-6)return p+dx*s;
        }
    }
    return {};
}

QList<int> surfaceOrder(QList<Projection> &surfaces,QPointF origin,double scale) {
    std::stable_sort(surfaces.begin(),surfaces.end(),[](const Projection &a,const Projection &b){return a.depth<b.depth;});
    QList<QRectF> bounds;
    for(const auto &surface:surfaces)bounds.push_back(surface.outline.boundingRect());
    QList<QList<int>> behind(surfaces.size());
    QList<int> marks(surfaces.size(),-1);
    QHash<int,QList<int>> bins;
    const bool dense=surfaces.size()>2200;
    const double binSize=scale/(dense?10:5), margin=scale*.00025;
    const auto large=[&](const QRectF &r){return r.width()*r.height()>scale*scale*.025;};
    const auto order=[&](int i,int j) {
        if(marks[j]==i)return;
        marks[j]=i;
        const auto area=bounds[i].intersected(bounds[j]);
        if(area.width()<margin||area.height()<margin)return;
        const auto sample=overlap(surfaces[i].outline,surfaces[j].outline,area.center());
        if(!sample)return;
        const double a=surfaces[i].ray(*sample,origin,scale),b=surfaces[j].ray(*sample,origin,scale);
        if(a<=0||b<=0)return;
        if(a>b+.000002)behind[j].push_back(i);
        else if(b>a+.000002)behind[i].push_back(j);
    };
    const auto cells=[&](const QRectF &r,const auto &visit) {
        for(int x=std::floor((r.left()-origin.x())/binSize);x<=std::floor((r.right()-origin.x())/binSize);++x)
            for(int y=std::floor((r.top()-origin.y())/binSize);y<=std::floor((r.bottom()-origin.y())/binSize);++y)
                visit(x*1024+y);
    };
    for(int i=0;i<bounds.size();++i){
        if(dense&&!large(bounds[i]))continue;
        cells(bounds[i],[&](int cell){
            auto &entries=bins[cell];
            for(int j:entries)order(i,j);
            entries.push_back(i);
        });
    }
    if(dense)for(int i=0;i<bounds.size();++i){
        if(large(bounds[i]))continue;
        cells(bounds[i],[&](int cell){
            const auto entries=bins.constFind(cell);
            if(entries!=bins.cend())for(int j:*entries)order(i,j);
        });
    }
    QList<int> result;
    QList<bool> done(surfaces.size(),false);
    const auto visit=[&](const auto &self,int i)->void{
        if(done[i])return;
        done[i]=true;
        for(int j:behind[i])self(self,j);
        result.push_back(i);
    };
    for(int i=0;i<surfaces.size();++i)visit(visit,i);
    return result;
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
    PictureReader loadPicture;
    MirrorReader loadMirror;
    MechanismReader loadMechanism;
    QString puzzle, state, pins;
    QVariantMap dimensions;
    QVariantList pictureTiles;
    QList<QColor> palette;
    Mesh base, custom, rig;
    struct Hit {int pick; QString move; QPainterPath path; QPointF center;};
    QList<Hit> hits;
    int selection=-1;
    double yaw=.56, pitch=.39, startYaw=.56, startPitch=.39, zoom=1, fraction=0, pinchDistance=0;
    QPointF start, offset;
    bool pinching=false;
    std::deque<Turn> pending;
    Turn current;
    QVariantAnimation animation;
    void prepareState(QString next);
    void nextAnimation();
    void resetView();
    void press(QPointF);
    void drag(QPointF);
    void release(QPointF);
    const Mesh& restMesh() const {return custom.surfaces.isEmpty()?base:custom;}
protected:
    bool event(QEvent *) override;
    void paintEvent(QPaintEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void wheelEvent(QWheelEvent *) override;
    void keyPressEvent(QKeyEvent *) override;
public:
    Diagram(Board &owner, PictureReader picture, MirrorReader mirror, MechanismReader mechanism)
        : QWidget(&owner), board(owner), loadPicture(std::move(picture)), loadMirror(std::move(mirror)), loadMechanism(std::move(mechanism)) {
        setAttribute(Qt::WA_AcceptTouchEvents);
        setFocusPolicy(Qt::StrongFocus);
        animation.setParent(this);
        animation.setObjectName("puzzleTurn");
        animation.setStartValue(0.);
        animation.setEndValue(1.);
        animation.setEasingCurve(QEasingCurve::InOutCubic);
        connect(&animation,&QVariantAnimation::valueChanged,this,[this](const QVariant &value) {fraction=value.toDouble();update();});
        connect(&animation,&QVariantAnimation::finished,this,[this] {
            fraction=0;
            rig={};
            if(base.isMechanism)custom={};
            if(pending.empty())prepareState(std::move(current.state));
            else {
                state=std::move(current.state);
                if(!base.isMechanism)prepareState(state);
            }
            current={};
            nextAnimation();
        });
    }
    void magnify(double factor, QPointF focus);
    void focusFace(int index);
    void configure(QString id, const QVariantMap &definition);
    void showState(QString next, const QVariantMap &motion);
    void animate(const QList<Turn> &turns);
    void setPins(QString next);
};

Board::Board(PictureReader picture, MirrorReader mirror, MechanismReader mechanism)
    : diagram(new Diagram(*this,std::move(picture),std::move(mirror),std::move(mechanism))) {
    auto *layout=new QVBoxLayout(this);
    layout->setContentsMargins(8,8,8,6);
    layout->setSpacing(2);
    diagram->setMinimumHeight(220);
    layout->addWidget(diagram,1);

    auto *actions=new QHBoxLayout;
    actions->setSpacing(4);
    actions->addStretch();
    const auto addZoom=[this,actions](const QString &label,double factor){
        auto *button=new md::MdButton(label,this);
        button->setVariant(md::ButtonVariant::Tonal);
        button->setButtonSize(md::ButtonSize::Small);
        actions->addWidget(button);
        connect(button,&QAbstractButton::clicked,this,[this,factor]{diagram->magnify(factor,diagram->rect().center());});
    };
    addZoom("放大",1.45);
    addZoom("缩小",1/1.45);
    addZoom("复位视图",0);
    layout->addLayout(actions);
    setMaximumHeight(392);
    setSizePolicy(QSizePolicy::Expanding,QSizePolicy::Expanding);
}

void Board::configure(QString id,const QVariantMap &definition){diagram->configure(std::move(id),definition);}
void Board::showState(QString next,const QVariantMap &motion){diagram->showState(std::move(next),motion);}
void Board::animate(const QList<Turn> &turns){diagram->animate(turns);}
void Board::focusFace(int index){diagram->focusFace(index);}
void Board::setPins(QString pins){diagram->setPins(std::move(pins));}

void Board::Diagram::resetView(){
    zoom=1;offset={};yaw=puzzle=="clock"?.38:.56;pitch=puzzle=="sq1"?.58:.39;update();
}
void Board::Diagram::focusFace(int index){
    if(index<0){resetView();return;}
    QVector3D n;
    if(puzzle=="clock")n={0,0,index==0?1.f:-1.f};
    else if(puzzle=="sq1")n={0,index==0?1.f:-1.f,0};
    else n=base.normals.value(index);
    if(n.isNull())return;
    yaw=std::atan2(n.x(),n.z());pitch=std::clamp(double(std::asin(n.y())),-1.54,1.54);
    zoom=1.16;offset={};selection=-1;update();
}
void Board::Diagram::configure(QString id,const QVariantMap &definition){
    animation.stop();pending.clear();current={};fraction=0;hits.clear();selection=-1;
    puzzle=std::move(id);dimensions=definition["dimensions"].toMap();pins.clear();state.clear();pictureTiles.clear();
    palette.clear();for(const auto &entry:definition["palette"].toStringList())palette<<QColor(entry);
    base=readMesh(definition["scene"].toMap());custom={};rig={};
    setAccessibleName(board.selectTile?"立体魔方录入。拖动查看各面，点按面片或用方向键选择后按回车录入。":"立体魔方。拖动或用方向键查看各面。");
    resetView();
}
void Board::Diagram::prepareState(QString next){
    const bool changed=state!=next||custom.surfaces.isEmpty();
    state=std::move(next);
    if(changed && puzzle=="mirror" && state.size()==54)custom=readMesh(loadMirror(state,dimensions));
    else if(changed && base.isMechanism && !state.isEmpty())custom=readMesh(loadMechanism(puzzle,state,{},pins));
    if(puzzle=="picture" && state.size()==60)pictureTiles=loadPicture(state);else pictureTiles.clear();
    update();
}
void Board::Diagram::showState(QString next,const QVariantMap &motion){
    if(motion.isEmpty()||state.isEmpty()||!isVisible()){
        animation.stop();pending.clear();current={};rig={};fraction=0;
        prepareState(std::move(next));
    }else animate({{std::move(next),motion,false}});
}

void Board::Diagram::animate(const QList<Turn> &turns){
    for(const auto &turn:turns)pending.push_back(turn);
    if(animation.state()!=QAbstractAnimation::Running)nextAnimation();
}

void Board::Diagram::nextAnimation(){
    if(pending.empty())return;
    current=std::move(pending.front());pending.pop_front();
    const auto token=current.motion.value("token").toString();
    if(base.isMechanism)rig=readMesh(loadMechanism(puzzle,state,token,current.motion.value("pinsBefore",pins).toString()));
    const bool longTurn=current.motion.value("flip").toBool()||token.endsWith('2');
    const int duration=token.startsWith("pin:")?220:current.fast?(longTurn?155:115):std::max(140,int((longTurn?470:365)/(1.+pending.size()*.15)));
    animation.setDuration(duration);
    animation.start();
    update();
}

void Board::Diagram::setPins(QString next){
    if(pins==next)return;
    pins=std::move(next);
    if(puzzle=="clock"&&!state.isEmpty()&&current.motion.isEmpty()){
        custom=readMesh(loadMechanism(puzzle,state,{},pins));
        update();
    }
}

void Board::Diagram::paintEvent(QPaintEvent*){
    QPainter p(this);
    p.setRenderHint(QPainter::Antialiasing);
    p.setClipRect(rect());
    QLinearGradient backdrop(0,0,width(),height());
    backdrop.setColorAt(0,QColor("#263a4c"));
    backdrop.setColorAt(1,QColor("#101b29"));
    p.setPen(Qt::NoPen);p.setBrush(backdrop);p.drawRoundedRect(rect(),17,17);
    const double scale=std::min(width(),height())*.435*zoom;
    if(scale<=0)return;
    const QPointF origin=QPointF(width()/2.,height()*.475)+offset;
    p.save();
    p.translate(origin+QPointF(0,scale*.77));p.scale(scale,scale*.29);
    QRadialGradient shadow(QPointF(0,0),.82);
    shadow.setColorAt(0,QColor(0,0,0,146));shadow.setColorAt(1,Qt::transparent);
    p.fillRect(QRectF(-.84,-.84,1.68,1.68),shadow);p.restore();

    const double cy=std::cos(yaw),sy=std::sin(yaw),cp=std::cos(pitch),sp=std::sin(pitch);
    const QVector3D right(cy,0,-sy),down(sy*sp,-cp,cy*sp),camera(sy*cp,sp,cy*cp);
    const auto axis=vector(current.motion.value("axis").toList());
    const double low=current.motion.value("low").toDouble(),high=current.motion.value("high").toDouble();
    const bool turning=!axis.isNull()&&fraction>0;
    const bool customMotion=!rig.surfaces.isEmpty();
    const auto &mesh=customMotion?rig:restMesh();
    const Rigid still;
    const Rigid rotation{QQuaternion::fromAxisAndAngle(axis,qRadiansToDegrees(current.motion.value("angle").toDouble()*fraction)),{},{}};
    QList<Rigid> drives;
    const auto unit=[](double x){return std::clamp(x,0.,1.);};
    for(const auto &drive:mesh.drives){
        const double shift=drive.phase==2?fraction:drive.phase==1?std::min(unit(fraction/.22),unit((1-fraction)/.22)):0;
        const double phase=drive.phase==1?unit((fraction-.18)/.64):fraction;
        drives.push_back({QQuaternion::fromAxisAndAngle(drive.axis,qRadiansToDegrees(drive.angle*phase)),drive.pivot,drive.drift*shift});
    }
    const bool splitShell=!mesh.isMechanism&&!mesh.hasAnchors&&mesh.plates==mesh.surfaces.size();
    std::array<QList<int>,3> slabs;
    const double infinity=std::numeric_limits<double>::infinity();
    double lower=-infinity,upper=infinity;
    QList<Projection> painted;painted.reserve(mesh.surfaces.size()/2+4);
    const auto screen=[&](const QVector3D &position){
        return origin+QPointF(dot(position,right),dot(position,down))*(scale*Lens/(Lens-dot(position,camera)));
    };
    const auto project=[&](const Surface &tile,const Rigid &transform,int slab){
        const auto center=transform.point(tile.center),normal=transform.normal(tile.normal);
        const double near=dot(normal,camera)*Lens, distance=near-dot(normal,center);
        if(distance<=.001*Lens)return;
        QPolygonF outline;outline.reserve(tile.points.size());
        for(const auto &point:tile.points)outline<<screen(transform.point(point));
        const auto light=std::clamp(.78f+.15f*dot(normal,camera)-.19f*dot(normal,down)-.12f*dot(normal,right),.47f,1.13f);
        painted.push_back({&tile,std::move(outline),screen(center),light,dot(center,camera),
                           distance,near,dot(normal,right),dot(normal,down)});
        if(splitShell)slabs[slab].push_back(painted.size()-1);
    };
    for(const auto &tile:mesh.surfaces){
        const float axial=dot(tile.anchor,axis);
        const int slab=axial<low?0:axial>high?2:1;
        if(tile.group>=0&&tile.group<drives.size())project(tile,drives[tile.group],slab);
        else project(tile,turning&&slab==1?rotation:still,slab);
    }
    const auto cuts=current.motion.value("cuts").toList();
    QList<Surface> caps;
    caps.reserve(2*cuts.size());
    for(int i=0;turning&&!mesh.hasAnchors&&i<cuts.size();++i){
        const auto points=cuts[i].toList();
        if(points.isEmpty())continue;
        const auto normal=i?-axis:axis;
        auto fixed=surface(-1,points,normal);fixed.fill=QColor("#394859");
        auto moving=fixed;moving.normal=-normal;
        if(i==0)lower=dot(fixed.center,axis);else upper=dot(fixed.center,axis);
        caps<<fixed<<moving;
        project(caps.at(caps.size()-2),still,i?2:0);
        project(caps.back(),rotation,1);
    }
    QList<int> order;
    if(splitShell){
        // The eye's position along the cut axis orders the convex slabs.
        const double eye=Lens*dot(camera,axis);
        const auto pieces=eye>=upper?std::array{0,1,2}:eye<=lower?std::array{2,1,0}:std::array{0,2,1};
        order.reserve(painted.size());
        for(int piece:pieces)order+=slabs[piece];
    }else order=surfaceOrder(painted,origin,scale);

    hits.clear();
    QStringList marks;
    if(puzzle=="band222"&&state.size()==24){
        marks=QStringList(24,QString());
        const int corners[8][3]={{3,4,9},{2,8,17},{0,16,21},{1,20,5},{13,11,6},{12,19,10},{14,23,18},{15,7,22}};
        for(const auto &slot:corners){
            QString code;for(int i:slot)code+=state[i];
            std::sort(code.begin(),code.end());
            const QString mark=(code=="DFL"||code=="BDL")?"A":(code=="BRU"||code=="BDR")?"B":"";
            for(int i:slot)marks[i]=mark;
        }
    }
    const bool plateDetail=!mesh.isMechanism&&mesh.plates<2200;
    for(int slot:order){
        const auto &item=painted[slot];
        const auto &tile=*item.tile;
        const auto i=tile.index;
        const bool fixed=tile.fill.isValid();
        if(!fixed&&i>=state.size())continue;
        auto outline=item.outline;
        if(!fixed&&plateDetail){
            p.setPen(Qt::NoPen);p.setBrush(lit(QColor("#273344"),item.light));p.drawPolygon(outline);
            for(auto &point:outline)point=item.center+(point-item.center)*Inset;
        }
        const auto fill=fixed?tile.fill:puzzle=="mirror"?QColor("#c6cfd5"):
            palette.isEmpty()?color(state[i],puzzle=="pyram"):palette.value(state[i].unicode()-65,QColor("#bfc9d0"));
        p.setBrush(lit(fill,item.light));
        p.setPen(QPen(fixed?QColor(16,26,36,75):plateDetail?QColor(235,245,252,92):QColor("#283446"),
                      fixed?.40:plateDetail?.82:.61,Qt::SolidLine,Qt::RoundCap,Qt::RoundJoin));
        p.drawPolygon(outline);
        if((tile.pick>=0&&board.selectTile)||(board.turn&&!tile.move.isEmpty())){
            QPainterPath path;path.addPolygon(item.outline);path.closeSubpath();
            hits.push_back({tile.pick,tile.move,std::move(path),item.center});
            if(selection==tile.pick&&board.selectTile){
                p.setBrush(Qt::NoBrush);p.setPen(QPen(QColor("#effaff"),2));p.drawPolygon(outline);
            }
        }
        if(puzzle=="picture"&&i>=0&&i<pictureTiles.size()&&outline.size()==4){
            QPainterPath clip;clip.addPolygon(outline);clip.closeSubpath();
            const auto a=outline[0],b=(outline[1]-a)/100.,d=(outline[3]-a)/100.;
            drawPicture(p,clip,QTransform(b.x(),b.y(),d.x(),d.y(),a.x(),a.y()),pictureTiles[i].toInt());
        }
        const QString tag=fixed?tile.label:puzzle=="mirror"?dimensions.value(state.mid(i,1)).toString():marks.value(i);
        if(!tag.isEmpty()){
            p.setPen(QColor("#1c3540"));p.drawText(outline.boundingRect(),Qt::AlignCenter,tag);
        }
    }
}

bool Board::Diagram::event(QEvent *event){
    switch(event->type()){
    case QEvent::TouchBegin:
    case QEvent::TouchUpdate:
    case QEvent::TouchEnd:{
        const auto touch=static_cast<QTouchEvent*>(event);
        if(touch->points().isEmpty())break;
        const auto pos=touch->points().first().position();
        if(touch->points().size()>1){
            const auto other=touch->points().at(1).position();
            const auto distance=QLineF(pos,other).length();
            if(pinchDistance>0&&distance>0)magnify(distance/pinchDistance,(pos+other)/2);
            pinchDistance=distance;pinching=true;
        }else if(event->type()==QEvent::TouchBegin){pinching=false;press(pos);}
        else if(event->type()==QEvent::TouchUpdate && !pinching)drag(pos);
        else if(event->type()==QEvent::TouchEnd){if(!pinching)release(pos);pinching=false;pinchDistance=0;}
        event->accept();return true;
    }
    case QEvent::TouchCancel:pinching=false;pinchDistance=0;event->accept();return true;
    default:break;
    }
    return QWidget::event(event);
}
void Board::Diagram::press(QPointF point){start=point;startYaw=yaw;startPitch=pitch;}
void Board::Diagram::mousePressEvent(QMouseEvent *e){if(e->button()==Qt::LeftButton)press(e->position());}
void Board::Diagram::mouseMoveEvent(QMouseEvent *e){if(e->buttons()&Qt::LeftButton)drag(e->position());}
void Board::Diagram::mouseReleaseEvent(QMouseEvent *e){if(e->button()==Qt::LeftButton)release(e->position());}
void Board::Diagram::wheelEvent(QWheelEvent *e){
    if(e->angleDelta().y()!=0)magnify(e->angleDelta().y()>0?1.35:1/1.35,e->position());
    e->accept();
}
void Board::Diagram::magnify(double factor,QPointF focus){
    if(factor==0){resetView();return;}
    const double next=std::clamp(zoom*factor,.65,4.);
    const QPointF target=focus-QPointF(width()/2.,height()*.475);
    offset=next<=1?QPointF():target-(target-offset)*(next/zoom);
    zoom=next;update();
}
void Board::Diagram::drag(QPointF point){
    const auto travel=point-start;
    if(travel.manhattanLength()<7)return;
    yaw=startYaw-travel.x()*.011;pitch=std::clamp(startPitch+travel.y()*.011,-1.54,1.54);
    update();
}
void Board::Diagram::release(QPointF point){
    if((point-start).manhattanLength()>7||!current.motion.isEmpty())return;
    for(auto it=hits.crbegin();it!=hits.crend();++it){
        if(!it->path.contains(point))continue;
        if(board.selectTile){selection=it->pick;board.selectTile(selection);update();}
        else if(board.turn&&!it->move.isEmpty())board.turn(it->move);
        return;
    }
}
void Board::Diagram::keyPressEvent(QKeyEvent *e){
    if(e->key()==Qt::Key_Home){resetView();return;}
    const int x=(e->key()==Qt::Key_Right)-(e->key()==Qt::Key_Left);
    const int y=(e->key()==Qt::Key_Down)-(e->key()==Qt::Key_Up);
    const bool activate=e->key()==Qt::Key_Return||e->key()==Qt::Key_Space;
    if(board.selectTile&&!(e->modifiers()&Qt::ShiftModifier)&&(x||y||activate)&&!hits.isEmpty()){
        const Hit *currentHit=nullptr;
        const QPointF origin(width()/2.,height()*.475);
        double best=1e9;
        for(auto it=hits.crbegin();it!=hits.crend();++it){
            if(it->pick==selection){currentHit=&*it;break;}
            const auto d=QLineF(it->center,origin).length();
            if(d<best){best=d;currentHit=&*it;}
        }
        if(activate){selection=currentHit->pick;board.selectTile(selection);update();return;}
        selection=currentHit->pick;best=1e9;
        for(const auto &hit:hits){
            const auto d=hit.center-currentHit->center;
            const double near=d.x()*x+d.y()*y,across=std::abs(d.x()*y-d.y()*x);
            if(hit.pick!=currentHit->pick&&near>0&&near+3*across<best){best=near+3*across;selection=hit.pick;}
        }
        update();return;
    }
    if(x||y){yaw+=x*.2;pitch=std::clamp(pitch-y*.2,-1.54,1.54);update();return;}
    QWidget::keyPressEvent(e);
}
