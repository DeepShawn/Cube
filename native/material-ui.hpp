#pragma once

#include "widgets/MdButton.h"
#include "widgets/MdCard.h"
#include "widgets/MdMessageBox.h"
#include "widgets/MdScrollArea.h"
#include "widgets/MdSelect.h"
#include "widgets/MdTable.h"
#include "widgets/MdTextField.h"
#include <algorithm>
#include <QDialog>
#include <QKeyEvent>
#include <QScroller>
#include <QScreen>
#include <QVBoxLayout>
#include <QVariant>

// MdTable paints rows at the Material list height. Give it a scroll viewport
// so long catalogues and score histories work with fingers, keys and wheels.
inline md::MdScrollArea *scrollTable(md::MdTable *table) {
    auto *scroll = new md::MdScrollArea;
    scroll->setWidgetResizable(true);
    scroll->setHorizontalScrollBarPolicy(Qt::ScrollBarAlwaysOff);
    scroll->setWidget(table);
    QScroller::grabGesture(scroll->viewport(), QScroller::TouchGesture);
    auto resizeRows = [table] { table->setMinimumHeight(table->heightForWidth(table->width())); };
    QObject::connect(table, &md::MdTable::rowCountChanged, table, resizeRows);
    QObject::connect(table, &md::MdTable::currentRowChanged, scroll, [table, scroll](int row) {
        if (row >= 0) scroll->ensureVisible(0, qRound(table->rowRect(row).center().y()), 0, qRound(table->rowHeight()/2));
    });
    resizeRows();
    return scroll;
}

inline QVBoxLayout *dialogCard(QDialog &dialog) {
    auto *shell = new QVBoxLayout(&dialog);
    shell->setContentsMargins(0, 0, 0, 0);
    auto *card = new md::MdCard(md::MdCardVariant::Filled);
    shell->addWidget(card);
    auto *layout = new QVBoxLayout(card);
    layout->setContentsMargins(12, 12, 12, 12);
    return layout;
}

// The library supplies the dialog surface and actions. A window-modal host
// handles platform back/Escape and prevents interaction with controls behind it.
inline bool materialMessage(QWidget *parent, const QString &title, const QString &body,
                            const QString &confirmLabel = {}) {
    using Standard = md::MdMessageBoxStandardButton;
    QDialog dialog(parent);
    dialog.setWindowTitle(title);
    auto *layout = new QVBoxLayout(&dialog);
    layout->setContentsMargins(0, 0, 0, 0);
    auto variant = confirmLabel.isEmpty() ? md::MdMessageBoxVariant::Information : md::MdMessageBoxVariant::Question;
    auto *box = new md::MdMessageBox(variant, title, body);
    layout->addWidget(box);
    if (confirmLabel.isEmpty()) box->setStandardButtons(Standard::Ok);
    else box->setStandardButtons(Standard::Yes | Standard::No);
    for (auto *button : box->buttons()) {
        switch (static_cast<Standard>(box->standardButtonValue(button))) {
        case Standard::Yes: button->setText(confirmLabel); break;
        case Standard::No:  button->setText("取消"); box->setEscapeButton(button); break;
        case Standard::Ok:  button->setText("确定"); break;
        default: break;
        }
    }
    QObject::connect(box,&md::MdMessageBox::finished,&dialog,[&dialog](int result){
        dialog.done(result==static_cast<int>(Standard::Yes)||result==static_cast<int>(Standard::Ok)
                    ? QDialog::Accepted : QDialog::Rejected);
    });
    return dialog.exec()==QDialog::Accepted;
}

// Retain Cube's stable model IDs and paint values independently of translated
// option text. Large lists need a searchable, scrollable picker on phones.
class ChoiceField final : public md::MdSelect {
    QVariantList values;
    bool needsList() const {
        return count() > 8 || (screen() && count() * 48 + 48 > screen()->availableGeometry().height());
    }
    void chooseFromList() {
        QDialog dialog(window());
        dialog.setWindowTitle(labelText().isEmpty() ? accessibleName() : labelText());
        auto *layout = dialogCard(dialog);
        auto *search = new md::MdTextField;
        search->setLabelText(QStringLiteral("搜索选项"));
        search->setAccessibleName(search->labelText());
        layout->addWidget(search);
        auto *table = new md::MdTable;
        table->setColumnCount(1);
        table->setShowHeader(false);
        table->setAccessibleName(dialog.windowTitle());
        layout->addWidget(scrollTable(table), 1);
        auto *cancel = new md::MdButton(QStringLiteral("取消"));
        cancel->setVariant(md::ButtonVariant::Text);
        layout->addWidget(cancel);
        connect(cancel, &QPushButton::clicked, &dialog, &QDialog::reject);
        QList<int> matches;
        auto filter = [&] {
            matches.clear();
            for (int i = 0; i < count(); ++i)
                if (itemText(i).contains(search->text().trimmed(), Qt::CaseInsensitive)) matches << i;
            table->setRowCount(matches.size());
            for (int row = 0; row < matches.size(); ++row) table->setCellText(row, 0, itemText(matches[row]));
            const int current = matches.indexOf(currentIndex());
            table->setCurrentRow(matches.isEmpty() ? -1 : std::max(0, current));
        };
        filter();
        connect(search, &QLineEdit::textChanged, &dialog, filter);
        int picked = -1;
        connect(table, &md::MdTable::cellActivated, &dialog, [&](int row, int) {
            picked = matches.value(row, -1);
            if (picked >= 0) dialog.accept();
        });
        const auto bounds = screen()->availableGeometry().size();
        dialog.resize(std::min(440, bounds.width()), std::min(560, bounds.height()));
        if (dialog.exec() == QDialog::Accepted && picked >= 0) setCurrentIndex(picked);
        setFocus(Qt::PopupFocusReason);
    }
protected:
    bool eventFilter(QObject *watched, QEvent *event) override {
        if (event->type() == QEvent::MouseButtonPress && qobject_cast<md::MdTextField*>(watched) && needsList()) {
            chooseFromList();
            return true;
        }
        return md::MdSelect::eventFilter(watched, event);
    }
    void keyPressEvent(QKeyEvent *e) override {
        if (needsList() && (e->key()==Qt::Key_Return || e->key()==Qt::Key_Enter || e->key()==Qt::Key_F4 ||
            e->key()==Qt::Key_Space || (e->key()==Qt::Key_Down && e->modifiers().testFlag(Qt::AltModifier)))) {
            chooseFromList();
            e->accept();
        } else md::MdSelect::keyPressEvent(e);
    }
public:
    explicit ChoiceField(const QString &label = {}) {
        setLabelText(label);
        setAccessibleName(label);
        setMinimumWidth(30);
        setSizePolicy(QSizePolicy::Ignored,QSizePolicy::Fixed);
    }
    void addItem(const QString &text, const QVariant &value = {}) {
        values << value;
        md::MdSelect::addItem(text);
    }
    void addItems(const QStringList &texts) { for (const auto &text : texts) addItem(text); }
    void clear() { values.clear(); md::MdSelect::clear(); }
    int findData(const QVariant &data) const { return values.indexOf(data); }
    QVariant currentData() const { return values.value(currentIndex()); }
};
