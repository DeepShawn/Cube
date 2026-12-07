#pragma once
#include <QJSEngine>
#include <QStringList>
#include <QVariant>
#include <QSet>

class Rules {
    QJSEngine engine;
    QJSValue api;
    QSet<QString> loaded;
public:
    explicit Rules(bool withTables = false);
    void interrupt(){engine.setInterrupted(true);}
    QVariant call(const QString& op, const QString& id = {}, const QStringList& args = {});
    static QStringList strings(const QVariant& value);
};
