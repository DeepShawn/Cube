#pragma once
#include "material-ui.hpp"
#include <QDesktopServices>
#include <QDialog>
#include <QFile>
#include <QJsonArray>
#include <QJsonDocument>
#include <QJsonObject>
#include <QLabel>
#include <QLineEdit>
#include <QPushButton>
#include <QRegularExpression>
#include <QUrl>
#include <QVBoxLayout>

class Collection final : public QDialog {
    md::MdTable *list;
    QList<int> filtered;
    md::MdTextField *query;
    ChoiceField *photos;
    QPushButton *article,*photo,*practice;
    QLabel *info,*count;
    QJsonArray rows;
    QString selection;
    static QString key(const QString &text){
        static const QRegularExpression separators(QStringLiteral("[^\\p{L}\\p{N}]"));
        return text.normalized(QString::NormalizationForm_KD).toCaseFolded().replace(QChar(0x00d7),'x').replace(QChar(0x2715),'x').remove(separators);
    }
    QJsonObject current() const {
        int i=filtered.value(list->currentRow(), -1);
        return i < 0 ? QJsonObject{} : rows.at(i).toObject();
    }
    void detail(){
        const auto row=current();const QString name=row["name"].toString();
        info->setText(name.isEmpty()?"没有匹配的资料。":name+" · "+row["family"].toString());
        photos->clear();
        for(const auto& value:row["photos"].toArray()){
            const auto url=QUrl::fromEncoded(value.toString().toUtf8());
            photos->addItem(url.fileName(QUrl::FullyDecoded),url);
        }
        photos->setEnabled(photos->count()>0);photo->setEnabled(photos->isEnabled());
        article->setEnabled(!row["source"].toString().isEmpty());practice->setEnabled(!row["id"].toString().isEmpty());
    }
    void filter(){
        const QString word=key(query->text());filtered.clear();
        for(int i=0;i<rows.size();++i){
            const auto row=rows.at(i).toObject();const QString name=row["name"].toString(),family=row["family"].toString();
            if(!key(name+" "+family).contains(word))continue;
            filtered << i;
        }
        list->setRowCount(filtered.size());
        for(int row=0;row<filtered.size();++row)list->setCellText(row,0,rows.at(filtered[row]).toObject()["name"].toString());
        count->setText(QString("显示 %1 / %2 项").arg(filtered.size()).arg(rows.size()));
        list->setCurrentRow(filtered.isEmpty()?-1:0);detail();
    }
    void open(const QUrl &url){
        if(url.scheme()=="https"&&!QDesktopServices::openUrl(url))info->setText("系统未能打开此链接。");
    }
public:
    explicit Collection(QWidget *parent):QDialog(parent){
        setWindowTitle("收藏与资料");resize(470,590);auto *box=dialogCard(*this);
        query=new md::MdTextField;query->setLeadingIconName("search");query->setAccessibleName("搜索收藏资料");query->setPlaceholderText("搜索实物名称或类别");box->addWidget(query);
        count=new QLabel;box->addWidget(count);list=new md::MdTable;list->setColumnCount(1);list->setShowHeader(false);list->setAccessibleName("收藏条目");box->addWidget(scrollTable(list),1);
        info=new QLabel;info->setWordWrap(true);box->addWidget(info);
        photos=new ChoiceField("选择原站照片");photos->setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);photos->setAccessibleName("选择原站照片");box->addWidget(photos);
        auto *actions=new QHBoxLayout;box->addLayout(actions);
        article=new md::MdButton("原站资料");photo=new md::MdButton("查看照片");practice=new md::MdButton("打开型号");
        for(auto *button:{article,photo,practice})actions->addWidget(button);
        auto *close=new md::MdButton("关闭");box->addWidget(close);
        connect(close,&QPushButton::clicked,this,&QDialog::reject);
        connect(query,&QLineEdit::textChanged,this,[this]{filter();});
        connect(list,&md::MdTable::currentRowChanged,this,[this]{detail();});
        connect(article,&QPushButton::clicked,this,[this]{open(QUrl(current()["source"].toString()));});
        connect(photo,&QPushButton::clicked,this,[this]{open(photos->currentData().toUrl());});
        connect(practice,&QPushButton::clicked,this,[this]{selection=current()["id"].toString();accept();});
        QFile file(":/cube/reference-index.json");if(file.open(QIODevice::ReadOnly))rows=QJsonDocument::fromJson(file.readAll()).array();
        filter();
    }
    QString selectedModel()const{return selection;}
    bool selfTest(){
        if(list->rowCount()!=rows.size()||list->rowCount()<599)return false;
        query->setText("Tetraminx");
        for(int i=0;i<list->rowCount();++i)if(list->cellText(i,0)=="Tetraminx"){
            list->setCurrentRow(i);return photos->count()>=1&&article->isEnabled();
        }
        return false;
    }
};
