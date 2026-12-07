#pragma once
#include <QJSEngine>
#include <QStringList>
#include <QVariant>
#include <memory>

class Rules {
    std::unique_ptr<QJSEngine> engine;
    QJSValue api;
    QString loaded;
    bool needsTables;
    bool seeded=false;
    void initialize();
public:
    explicit Rules(bool withTables = false);
    void interrupt(){engine->setInterrupted(true);}
    QVariant call(const QString& op,const QString& id = {},const QStringList& args = {});
    static QStringList strings(const QVariant& value);
};
