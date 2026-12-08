#pragma once

#include <QtGlobal>
#include <QString>
#if defined(Q_OS_ANDROID) || defined(Q_OS_IOS)
#include <QFileDialog>
#else
#include "material-ui.hpp"
#include "widgets/MdFileDialog.h"
#include <algorithm>
#include <QDir>
#include <QFileInfo>
#include <QStandardPaths>
#endif

inline QString chooseScoreFile(QWidget *parent, bool save) {
    const QString title = save ? QStringLiteral("导出成绩") : QStringLiteral("导入成绩");
    const QString filter = QStringLiteral("JSON (*.json)");
    const QString defaultName = QStringLiteral("cube-scores.json");
#if defined(Q_OS_ANDROID) || defined(Q_OS_IOS)
    // The OS document provider grants access to files outside the app sandbox.
    return save ? QFileDialog::getSaveFileName(parent, title, defaultName, filter)
                : QFileDialog::getOpenFileName(parent, title, {}, filter);
#else
    QDialog dialog(parent);
    dialog.setWindowTitle(title);
    dialog.resize(720, 560);
    auto *layout = new QVBoxLayout(&dialog);
    layout->setContentsMargins(0, 0, 0, 0);
    auto *scroll = new md::MdScrollArea;
    scroll->setWidgetResizable(true);
    layout->addWidget(scroll);
    auto *picker = new md::MdFileDialog;
    scroll->setWidget(picker);
    const auto fitEntries = [picker] {
        // This release paints a 56dp list row per entry. Keep its last row
        // reachable with the scrollbar even in a directory with many files.
        const qsizetype height = 240 + picker->entries().size() * 56;
        picker->setMinimumHeight(int(std::clamp<qsizetype>(height, 400, QWIDGETSIZE_MAX)));
    };
    QObject::connect(picker, &md::MdFileDialog::entriesChanged, &dialog, fitEntries);
    picker->setTitle(title);
    picker->setMode(save ? md::MdFileDialogMode::SaveFile : md::MdFileDialogMode::OpenFile);
    picker->setNameFilters({filter});
    QString dir = QStandardPaths::writableLocation(QStandardPaths::DocumentsLocation);
    picker->setDirectory(QDir(dir).exists() && !dir.isEmpty() ? dir : QDir::homePath());
    if (save) picker->setSelectedName(defaultName);
    fitEntries();

    QString result;
    QObject::connect(picker, &md::MdFileDialog::rejected, &dialog, &QDialog::reject);
    QObject::connect(picker, &md::MdFileDialog::accepted, &dialog, [&](const QString &selected) {
        QFileInfo file(selected);
        if (file.isDir()) {
            picker->setDirectory(file.absoluteFilePath());
            return;
        }
        if (!save && !file.isFile()) {
            materialMessage(&dialog, QStringLiteral("导入成绩"), QStringLiteral("请选择存在的成绩文件。"));
            return;
        }
        QString path = file.absoluteFilePath();
        if (save && file.suffix().isEmpty()) path += QStringLiteral(".json");
        if (save && QFileInfo::exists(path) &&
            !materialMessage(&dialog, QStringLiteral("覆盖现有文件？"), path, QStringLiteral("覆盖"))) return;
        result = path;
        dialog.accept();
    });
    return dialog.exec() == QDialog::Accepted ? result : QString();
#endif
}
