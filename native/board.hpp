#pragma once
#include <QWidget>
#include <QImage>
#include <QVariantMap>
#include <QPainterPath>
#include <functional>

class Board final : public QWidget {
    QString puzzle, state;
    QStringList faces;
    std::function<QVariantList(const QString&)> loadPictureTiles;
    int faceSize=9;
    QList<QPainterPath> tiles;
    QImage glass;
    QVariantList polygons, pictureTiles;
    QStringList palette;
    QStringList modelFaces;
    QVariantMap dimensions;
    double zoom=1;
    QPointF offset, dragOffset;
    QWidget *tools;
    void magnify(double factor,QPointF focus);
    QPoint start;
    int startIndex=-1;
    void rebuild();
    int hit(const QPointF &p) const;
protected:
    void paintEvent(QPaintEvent *) override;
    void mousePressEvent(QMouseEvent *) override;
    void mouseReleaseEvent(QMouseEvent *) override;
    void mouseMoveEvent(QMouseEvent *) override;
    void wheelEvent(QWheelEvent *) override;
    void resizeEvent(QResizeEvent *) override;
public:
    explicit Board(std::function<QVariantList(const QString&)> reader);
    std::function<void(int)> selectTile;
    std::function<void(QString)> turn;
    void configure(QString id, const QVariantMap& definition);
    void showState(QString next);
    static QColor color(QChar face);
};
