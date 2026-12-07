#pragma once
#include <QPushButton>
#include <QImage>
#include <QPainterPath>
#include <QPainter>
#include <QEnterEvent>
#include <QMouseEvent>
#include <QVariantAnimation>
#include <algorithm>
#include <cmath>
#include "paint.hpp"

class GlassAction final : public QPushButton {
    QVariantAnimation pulse;
    qreal amount=0;
    QImage surface;
    double lightAngle=-0.785398;
    bool hovering=false;
protected:
    void paintEvent(QPaintEvent*) override {
        QPainter p(this); p.setRenderHint(QPainter::Antialiasing);
        // liquid-glass GlassLayer grows to 1.04 on hover, 1.08 on press,
        // capped at six pixels. The native impact and label remain accessible.
        QRectF body=QRectF(rect()).adjusted(4,3,-4,-3);
        const double dx=std::min(3.,body.width()*.04*amount),dy=std::min(3.,body.height()*.04*amount);
        body.adjust(-dx,-dy,dx,dy);
        if(surface.size()!=size()&&width()>0&&height()>0){
            liquidui::Paint optics;optics.begin(width(),height(),1,liquidui::rgb(0xedf3ef));
            const liquidui::Rect canvas{0,0,float(width()),float(height())};
            optics.gradient(canvas,9,115,{{liquidui::rgb(0xb9dbca),0},{liquidui::rgb(0xe4eaf5),1}});
            optics.glass(canvas.inset(1,1),canvas.h/2,liquidui::rgb(0xffffff,.23f),3,9,1.05f,.12f,1,.36f,1.35f,1,float(lightAngle));
            surface=QImage(reinterpret_cast<const uchar*>(optics.pixels()),width(),height(),QImage::Format_ARGB32).copy();
        }
        QPainterPath clip;clip.addRoundedRect(body,body.height()/2,body.height()/2);p.setClipPath(clip);p.drawImage(body,surface);
        p.setClipping(false);p.setBrush(Qt::NoBrush);p.setPen(QPen(hasFocus()?QColor("#367e6a"):QColor("#a4c3b6"),hasFocus()?2:1));p.drawRoundedRect(body,body.height()/2,body.height()/2);
        p.setPen(isEnabled()?QColor("#183c31"):QColor("#87958e"));p.drawText(rect(),Qt::AlignCenter,text());
    }
    void enterEvent(QEnterEvent* e) override {QPushButton::enterEvent(e);hovering=true;animate(.5);}
    void leaveEvent(QEvent* e) override {QPushButton::leaveEvent(e);hovering=false;if(!isDown())animate(0);}
    void mousePressEvent(QMouseEvent* e) override {
        const QPointF delta=e->position()-rect().center();lightAngle=std::round(std::atan2(delta.y(),delta.x())*360/3.141592653589793)*3.141592653589793/360;
        surface={};QPushButton::mousePressEvent(e);
    }
    void animate(qreal to){pulse.stop();pulse.setStartValue(amount);pulse.setEndValue(to);pulse.start();}
public:
    explicit GlassAction(const QString &text):QPushButton(text) {
        setMinimumSize(26,38);setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
        pulse.setDuration(250);pulse.setEasingCurve(QEasingCurve::OutCubic);
        connect(&pulse,&QVariantAnimation::valueChanged,this,[this](const QVariant& v){amount=v.toDouble();update();});
        connect(this,&QPushButton::pressed,this,[this]{animate(1);});
        connect(this,&QPushButton::released,this,[this]{animate(hovering?.5:0);});
    }
};
