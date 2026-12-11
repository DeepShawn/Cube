#pragma once
#include "widgets/MdCard.h"
#include <QVariantMap>
#include <functional>

class Board final : public md::MdCard {
    class Diagram;
    Diagram *diagram;
public:
    using PictureReader = std::function<QVariantList(const QString&)>;
    using MirrorReader = std::function<QVariantMap(const QString&, const QVariantMap&)>;
    using MechanismReader = std::function<QVariantMap(const QString&, const QString&, const QString&, const QString&)>;
    struct Turn {QString state;QVariantMap motion;bool fast;};

    Board(PictureReader picture, MirrorReader mirror, MechanismReader mechanism);
    std::function<void(int)> selectTile;
    std::function<void(QString)> turn;
    void configure(QString id, const QVariantMap &definition);
    void showState(QString next, const QVariantMap &motion = {});
    void animate(const QList<Turn> &turns);
    void focusFace(int index);
    void setPins(QString pins);
};
