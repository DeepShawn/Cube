#pragma once
#include <QWidget>
#include <QImage>
#include <QPainterPath>
#include <functional>

class Board final : public QWidget {
    QString puzzle, state;
    QStringList faces;
    int faceSize=9;
    QList<QPainterPath> tiles;
    QImage glass;
    QPoint start;
    int startIndex=-1;
    void rebuild();
    int hit(const QPointF &p) const;
protected:
    void paintEvent(QPaintEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
    void resizeEvent(QResizeEvent *) override;
public:
    Board();
    std::function<void(int)> selectTile;
    std::function<void(QString)> turn;
    void configure(QString id, QStringList faceNames, int perFace);
    void showState(QString next);
    static QColor color(QChar face);
};
