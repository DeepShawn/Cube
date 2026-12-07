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
Rules::Rules(bool withTables):needsTables(withTables){initialize();}
void Rules::initialize(){
    api=QJSValue();engine=std::make_unique<QJSEngine>();seeded=false;loaded.clear();
    checked(engine->evaluate(resource("rules.js"), "rules.js"));
    api=engine->globalObject().property("CubeRules");
    checked(api.property("registerIndex").call({QJSValue(resource("index.json"))}));

}
QVariant Rules::call(const QString& op,const QString& id,const QStringList& args) {
    // Each worker uses one model. The foreground engine can switch large
    // models repeatedly, so release the previous model's heap as a unit.
    if(!loaded.isEmpty()&&!id.isEmpty()&&loaded!=id)initialize();
    if(id.startsWith("pg-")&&loaded!=id){
        checked(api.property("registerModel").call({QJSValue(resource(id+".json"))}));loaded=id;
    }
    const bool hasTraces=args.size()>3&&!args[2].isEmpty()&&!args[3].isEmpty();
    const bool usesCubeTables=id=="333"||id=="222"||id=="mirror"||id=="picture"||(id.startsWith("pg-")&&!hasTraces);
    if(needsTables&&!seeded&&op=="solve"&&usesCubeTables){
        checked(api.property("seedTables").call({QJSValue(resource("tables.json"))}));seeded=true;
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
