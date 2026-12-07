#include "engine.hpp"
#include <QFile>
#include <stdexcept>

namespace {
QString resource(const QString &path) {
    QFile file(":/cube/" + path);
    if (!file.open(QIODevice::ReadOnly)) throw std::runtime_error(("Missing resource: "+path).toStdString());
    return QString::fromUtf8(file.readAll());
}
QJSValue checked(QJSValue result) {
    if (result.isError()) throw std::runtime_error((result.toString() + "\n" + result.property("stack").toString()).toStdString());
    return result;
}
}
Rules::Rules(bool withTables) {
    checked(engine.evaluate(resource("rules.js"), "rules.js"));
    api=engine.globalObject().property("CubeRules");
    checked(api.property("registerIndex").call({QJSValue(resource("index.json"))}));
    if (withTables) checked(api.property("seedTables").call({QJSValue(resource("tables.json"))}));
}
QVariant Rules::call(const QString& op,const QString& id,const QStringList& args) {
    if(id.startsWith("pg-")&&!loaded.contains(id)){
        checked(api.property("registerModel").call({QJSValue(resource(id+".json"))}));loaded.insert(id);
    }
    QJSValueList list{QJSValue(op),QJSValue(id)};
    for (const auto& value:args) list.append(QJSValue(value));
    return checked(api.property("invoke").call(list)).toVariant();
}
QStringList Rules::strings(const QVariant& value) {
    QStringList list;
    for (const auto &item:value.toList()) list.append(item.toString());
    return list;
}
