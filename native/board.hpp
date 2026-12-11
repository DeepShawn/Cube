#pragma once
#include "widgets/MdCard.h"
#include <QVariantMap>
#include <functional>

class Board final : public md::MdCard {
    class Diagram;
    Diagram *diagram;
public:
    explicit Board(std::function<QVariantList(const QString&)> reader,
                   std::function<QVariantMap(const QString&, const QVariantMap&)> mirrorReader);
    std::function<void(int)> selectTile;
    std::function<void(QString)> turn;
    void configure(QString id, const QVariantMap& definition);
    void showState(QString next, const QVariantMap &motion = {});
};
