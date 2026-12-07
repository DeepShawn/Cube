#pragma once
#include <QProxyStyle>
#include <QCache>
#include <QImage>
#include <QPainter>
#include <QStyleOption>
#include <QStyleFactory>
#include "paint.hpp"

// Qt owns input, keyboard, accessibility, menus and editing. LiquidUI paints
// the panel, fields, segmented tabs and check controls behind those behaviors.
class LiquidStyle final : public QProxyStyle {
    mutable QCache<QString,QImage> cache{16384};
    void surface(QPainter* target,const QRect& r,int role,bool active=false) const {
        if(r.width()<2||r.height()<2)return;
        const int w=std::min(r.width(),480),h=std::min(r.height(),120);
        QString key=QString("%1/%2/%3/%4").arg(w).arg(h).arg(role).arg(active);
        auto im=cache.object(key);
        if(!im){
            liquidui::Paint paint;paint.begin(w,h,1,liquidui::rgb(0xf0f5f1));
            const liquidui::Rect area{.5,.5,float(w-1),float(h-1)};float radius=role==0?10:std::min(float(h)/2,16.f);
            paint.gradient(area,radius,115,{{liquidui::rgb(0xe0ede5),0},{liquidui::rgb(0xf1f2f9),1}});
            // Same along-rim optics as LiquidUI native/core/controls.cpp fields.
            paint.glass(area,radius,liquidui::rgb(active?0xa3dec6:0xffffff,active?.58f:.24f),
                        3,6,1,.5f,1,.5f,1.95f,1,0,2,1,liquidui::RimLight::Along);
            im=new QImage(QImage(reinterpret_cast<const uchar*>(paint.pixels()),w,h,QImage::Format_ARGB32).copy());
            cache.insert(key,im,std::max(1,w*h*4/1024));
        }
        target->drawImage(r,*im);
    }
public:
    LiquidStyle():QProxyStyle(QStyleFactory::create("Fusion")) {}
    void drawPrimitive(PrimitiveElement element,const QStyleOption* o,QPainter* p,const QWidget* w=nullptr) const override {
        if(element==PE_PanelLineEdit||element==PE_FrameLineEdit||element==PE_FrameTabWidget||
           (element==PE_Frame&&w&&w->objectName()=="cubeCard")){
            surface(p,o->rect,element==PE_FrameTabWidget||element==PE_Frame?0:1,o->state&State_HasFocus);return;
        }
        if(element==PE_IndicatorCheckBox){
            p->save();p->setRenderHint(QPainter::Antialiasing);
            auto r=o->rect.adjusted(0,1,0,-1);const bool checked=o->state&State_On;surface(p,r,2,checked);
            const int d=std::max(4,r.height()-5);const int x=checked?r.right()-d-2:r.left()+2;p->setBrush(checked?QColor("#2f745c"):QColor("#7b8680"));p->setPen(Qt::NoPen);p->drawEllipse(QRectF(x,r.center().y()-d/2.,d,d));p->restore();return;
        }
        QProxyStyle::drawPrimitive(element,o,p,w);
    }
    void drawControl(ControlElement element,const QStyleOption* o,QPainter* p,const QWidget* w=nullptr) const override {
        if(element==CE_TabBarTabShape){surface(p,o->rect.adjusted(1,1,-1,-1),1,o->state&State_Selected);return;}
        if(element==CE_ScrollBarSlider){surface(p,o->rect,1,true);return;}
        QProxyStyle::drawControl(element,o,p,w);
    }
    void drawComplexControl(ComplexControl c,const QStyleOptionComplex* o,QPainter* p,const QWidget* w=nullptr) const override {
        if(c==CC_ComboBox){
            surface(p,o->rect,1,o->state&State_HasFocus);
            QStyleOption arrow;arrow.rect=subControlRect(c,o,SC_ComboBoxArrow,w).adjusted(4,4,-4,-4);arrow.state=o->state;
            QProxyStyle::drawPrimitive(PE_IndicatorArrowDown,&arrow,p,w);return;
        }
        if(c==CC_ScrollBar){surface(p,o->rect,0);surface(p,subControlRect(c,o,SC_ScrollBarSlider,w),1,true);return;}
        QProxyStyle::drawComplexControl(c,o,p,w);
    }
    int pixelMetric(PixelMetric metric,const QStyleOption* o=nullptr,const QWidget* w=nullptr) const override {
        if(metric==PM_IndicatorWidth)return 31;
        if(metric==PM_IndicatorHeight)return 18;
        return QProxyStyle::pixelMetric(metric,o,w);
    }
};
