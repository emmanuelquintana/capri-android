// (1.17.0) The page where your fixed payments and your budgets are kept (bills.html): what she warns you about before a charge
// (bills.js, localStorage capri.bills) and the spending limit of each category (the expense book, capri.expenses). Everything
// stays on this phone: nothing here goes to the account copy or to her AI. Text is set with textContent only.
import { loadBills, saveBills } from './bills.js';
import { loadBook, saveBook } from './expenses.js';
import { budgetState, money, catName, CATS, defaultCurrency, totals } from './expenses-core.js';
import { upcoming, newBill, normalize, monthlyEstimate } from './bills-core.js';

const bridge = window.CapriPage;
const info = (() => { try { return JSON.parse(bridge?.info?.() || '{}'); } catch { return {}; } })();
const LANGS = ['es', 'en', 'fr', 'pt', 'ru', 'vi', 'ja', 'de', 'it'];
const nav = String(navigator.language || '');
const lang = LANGS.includes(info.lang) ? info.lang : (LANGS.includes(nav.slice(0, 2)) ? nav.slice(0, 2) : 'es');
const locale = nav.slice(0, 2) === lang ? nav : lang; // her language wins; the phone's region only refines it (es-MX)
const I18N = {
  es: { title: 'Pagos y presupuesto', spentLabel: 'Gastado este mes', ofLimit: 'de tu límite de {limit}', fixedMonth: 'Pagos fijos al mes', others: 'Otras monedas: {list}', budgetsTitle: 'Presupuestos', budgetsEmpty: 'Aún no tienes presupuestos. Di «presupuesto de comida 3000» o agrégalo aquí.', budgetAdd: '+ Presupuesto', budgetPick: '¿Para qué categoría?', budgetAll: 'Ya tienes presupuesto en todas las categorías.', budgetOf: '{used} de {budget}', budgetAmount: 'Monto al mes', budgetSave: 'Guardar', budgetRemove: 'Quitar', budgetSure: '¿Quitar este presupuesto?', budgetSaved: 'Presupuesto guardado.', budgetRemoved: 'Presupuesto quitado.', budgetNeed: 'Pon un monto mayor que cero.', billsTitle: 'Pagos fijos', billsEmpty: 'No tienes pagos fijos. Di «Netflix cobra 199 cada mes el día 5».', billAdd: '+ Nuevo pago', billNew: 'Nuevo pago', dueToday: 'Cobra hoy', dueTomorrow: 'Cobra mañana', dueIn: 'Cobra {d} · en {n} días', paused: 'Pausado', active: 'Activo', name: 'Nombre', amount: 'Monto (vacío si no lo sabes)', freq: 'Frecuencia', freqMonth: 'Cada mes', freqYear: 'Cada año', freqWeek: 'Cada semana', day: 'Día', month: 'Mes', weekday: 'Día de la semana', cat: 'Categoría', lead: 'Avisar', leadSame: 'el mismo día', lead1: '1 día antes', leadN: '{n} días antes', hour: 'Hora del aviso', auto: 'Anotarlo en mis gastos cuando cobren', clamp: 'Si el mes no tiene ese día, cobra el último día.', save: 'Guardar', cancel: 'Cerrar', del: 'Borrar', sure: '¿Borrar este pago?', saved: 'Guardado.', deleted: 'Borrado.', needName: 'Ponle un nombre.', needAmount: 'El monto debe ser un número mayor que cero.', max: 'Ya tienes 60 pagos. Borra uno para añadir otro.', invalid: 'No pude guardarlo. Revisa los datos.', privacy: 'Capri no lee tu banco. Solo guarda lo que tú escribes, en este teléfono.', say: 'Di: «Netflix cobra 199 cada mes el día 5»' },
  en: { title: 'Bills and budget', spentLabel: 'Spent this month', ofLimit: 'of your {limit} limit', fixedMonth: 'Fixed payments a month', others: 'Other currencies: {list}', budgetsTitle: 'Budgets', budgetsEmpty: 'No budgets yet. Say “food budget 3000” or add one here.', budgetAdd: '+ Budget', budgetPick: 'Which category?', budgetAll: 'Every category already has a budget.', budgetOf: '{used} of {budget}', budgetAmount: 'Amount a month', budgetSave: 'Save', budgetRemove: 'Remove', budgetSure: 'Remove this budget?', budgetSaved: 'Budget saved.', budgetRemoved: 'Budget removed.', budgetNeed: 'Enter an amount above zero.', billsTitle: 'Fixed payments', billsEmpty: 'No fixed payments yet. Say “Netflix costs 199 every month on the 5th”.', billAdd: '+ New payment', billNew: 'New payment', dueToday: 'Due today', dueTomorrow: 'Due tomorrow', dueIn: 'Due {d} · in {n} days', paused: 'Paused', active: 'Active', name: 'Name', amount: 'Amount (empty if you don’t know it)', freq: 'How often', freqMonth: 'Every month', freqYear: 'Every year', freqWeek: 'Every week', day: 'Day', month: 'Month', weekday: 'Day of the week', cat: 'Category', lead: 'Warn me', leadSame: 'the same day', lead1: '1 day before', leadN: '{n} days before', hour: 'Warning time', auto: 'Log it in my expenses when it’s charged', clamp: 'If the month doesn’t have that day, it’s charged on the last day.', save: 'Save', cancel: 'Close', del: 'Delete', sure: 'Delete this payment?', saved: 'Saved.', deleted: 'Deleted.', needName: 'Give it a name.', needAmount: 'The amount must be a number above zero.', max: 'You already have 60 payments. Delete one to add another.', invalid: 'I couldn’t save it. Check the details.', privacy: 'Capri doesn’t read your bank. It only keeps what you type, on this phone.', say: 'Say: “Netflix costs 199 every month on the 5th”' },
  fr: { title: 'Paiements et budget', spentLabel: 'Dépensé ce mois-ci', ofLimit: 'sur ta limite de {limit}', fixedMonth: 'Paiements fixes par mois', others: 'Autres devises : {list}', budgetsTitle: 'Budgets', budgetsEmpty: 'Pas encore de budget. Dis « budget nourriture 3000 » ou ajoute-en un ici.', budgetAdd: '+ Budget', budgetPick: 'Quelle catégorie ?', budgetAll: 'Chaque catégorie a déjà un budget.', budgetOf: '{used} sur {budget}', budgetAmount: 'Montant par mois', budgetSave: 'Enregistrer', budgetRemove: 'Retirer', budgetSure: 'Retirer ce budget ?', budgetSaved: 'Budget enregistré.', budgetRemoved: 'Budget retiré.', budgetNeed: 'Mets un montant supérieur à zéro.', billsTitle: 'Paiements fixes', billsEmpty: 'Pas encore de paiement fixe. Dis « Netflix coûte 199 chaque mois le 5 ».', billAdd: '+ Nouveau paiement', billNew: 'Nouveau paiement', dueToday: 'Prélevé aujourd’hui', dueTomorrow: 'Prélevé demain', dueIn: 'Prélevé {d} · dans {n} jours', paused: 'En pause', active: 'Actif', name: 'Nom', amount: 'Montant (vide si tu ne le sais pas)', freq: 'Fréquence', freqMonth: 'Chaque mois', freqYear: 'Chaque année', freqWeek: 'Chaque semaine', day: 'Jour', month: 'Mois', weekday: 'Jour de la semaine', cat: 'Catégorie', lead: 'Prévenir', leadSame: 'le jour même', lead1: '1 jour avant', leadN: '{n} jours avant', hour: 'Heure de l’alerte', auto: 'Le noter dans mes dépenses le jour du prélèvement', clamp: 'Si le mois n’a pas ce jour, il est prélevé le dernier jour.', save: 'Enregistrer', cancel: 'Fermer', del: 'Supprimer', sure: 'Supprimer ce paiement ?', saved: 'Enregistré.', deleted: 'Supprimé.', needName: 'Donne-lui un nom.', needAmount: 'Le montant doit être un nombre supérieur à zéro.', max: 'Tu as déjà 60 paiements. Supprimes-en un pour en ajouter un autre.', invalid: 'Je n’ai pas pu l’enregistrer. Vérifie les détails.', privacy: 'Capri ne lit pas ta banque. Elle garde seulement ce que tu écris, sur ce téléphone.', say: 'Dis : « Netflix coûte 199 chaque mois le 5 »' },
  pt: { title: 'Contas e orçamento', spentLabel: 'Gasto neste mês', ofLimit: 'do seu limite de {limit}', fixedMonth: 'Pagamentos fixos por mês', others: 'Outras moedas: {list}', budgetsTitle: 'Orçamentos', budgetsEmpty: 'Ainda não há orçamentos. Diga «orçamento de comida 3000» ou adicione um aqui.', budgetAdd: '+ Orçamento', budgetPick: 'Qual categoria?', budgetAll: 'Todas as categorias já têm orçamento.', budgetOf: '{used} de {budget}', budgetAmount: 'Valor por mês', budgetSave: 'Salvar', budgetRemove: 'Remover', budgetSure: 'Remover este orçamento?', budgetSaved: 'Orçamento salvo.', budgetRemoved: 'Orçamento removido.', budgetNeed: 'Coloque um valor maior que zero.', billsTitle: 'Pagamentos fixos', billsEmpty: 'Ainda não há pagamentos fixos. Diga «Netflix cobra 199 todo mês no dia 5».', billAdd: '+ Novo pagamento', billNew: 'Novo pagamento', dueToday: 'Cobra hoje', dueTomorrow: 'Cobra amanhã', dueIn: 'Cobra {d} · em {n} dias', paused: 'Pausado', active: 'Ativo', name: 'Nome', amount: 'Valor (vazio se não souber)', freq: 'Frequência', freqMonth: 'Todo mês', freqYear: 'Todo ano', freqWeek: 'Toda semana', day: 'Dia', month: 'Mês', weekday: 'Dia da semana', cat: 'Categoria', lead: 'Avisar', leadSame: 'no mesmo dia', lead1: '1 dia antes', leadN: '{n} dias antes', hour: 'Hora do aviso', auto: 'Anotar nos meus gastos quando cobrarem', clamp: 'Se o mês não tiver esse dia, cobra no último dia.', save: 'Salvar', cancel: 'Fechar', del: 'Apagar', sure: 'Apagar este pagamento?', saved: 'Salvo.', deleted: 'Apagado.', needName: 'Dê um nome.', needAmount: 'O valor precisa ser um número maior que zero.', max: 'Você já tem 60 pagamentos. Apague um para adicionar outro.', invalid: 'Não consegui salvar. Confira os dados.', privacy: 'A Capri não lê seu banco. Ela guarda só o que você escreve, neste celular.', say: 'Diga: «Netflix cobra 199 todo mês no dia 5»' },
  ru: { title: 'Платежи и бюджет', spentLabel: 'Потрачено в этом месяце', ofLimit: 'из лимита {limit}', fixedMonth: 'Постоянные платежи в месяц', others: 'Другие валюты: {list}', budgetsTitle: 'Бюджеты', budgetsEmpty: 'Бюджетов пока нет. Скажи «бюджет на еду 3000» или добавь здесь.', budgetAdd: '+ Бюджет', budgetPick: 'Для какой категории?', budgetAll: 'У всех категорий уже есть бюджет.', budgetOf: '{used} из {budget}', budgetAmount: 'Сумма в месяц', budgetSave: 'Сохранить', budgetRemove: 'Убрать', budgetSure: 'Убрать этот бюджет?', budgetSaved: 'Бюджет сохранён.', budgetRemoved: 'Бюджет убран.', budgetNeed: 'Укажи сумму больше нуля.', billsTitle: 'Постоянные платежи', billsEmpty: 'Постоянных платежей пока нет. Скажи «Netflix списывает 199 каждый месяц 5-го».', billAdd: '+ Новый платёж', billNew: 'Новый платёж', dueToday: 'Списание сегодня', dueTomorrow: 'Списание завтра', dueIn: 'Списание {d} · через {n} дн.', paused: 'На паузе', active: 'Активен', name: 'Название', amount: 'Сумма (пусто, если не знаешь)', freq: 'Как часто', freqMonth: 'Каждый месяц', freqYear: 'Каждый год', freqWeek: 'Каждую неделю', day: 'День', month: 'Месяц', weekday: 'День недели', cat: 'Категория', lead: 'Напомнить', leadSame: 'в тот же день', lead1: 'за 1 день', leadN: 'за {n} дн.', hour: 'Время напоминания', auto: 'Записывать в расходы в день списания', clamp: 'Если в месяце нет такого дня, списание в последний день.', save: 'Сохранить', cancel: 'Закрыть', del: 'Удалить', sure: 'Удалить этот платёж?', saved: 'Сохранено.', deleted: 'Удалено.', needName: 'Дай название.', needAmount: 'Сумма должна быть числом больше нуля.', max: 'Уже 60 платежей. Удали один, чтобы добавить другой.', invalid: 'Не получилось сохранить. Проверь данные.', privacy: 'Capri не читает твой банк. Здесь хранится только то, что ты написал(а), и только на этом телефоне.', say: 'Скажи: «Netflix списывает 199 каждый месяц 5-го»' },
  vi: { title: 'Thanh toán và ngân sách', spentLabel: 'Đã chi tháng này', ofLimit: 'trên hạn mức {limit}', fixedMonth: 'Thanh toán cố định mỗi tháng', others: 'Tiền tệ khác: {list}', budgetsTitle: 'Ngân sách', budgetsEmpty: 'Chưa có ngân sách. Hãy nói «ngân sách ăn uống 3000» hoặc thêm ở đây.', budgetAdd: '+ Ngân sách', budgetPick: 'Danh mục nào?', budgetAll: 'Mọi danh mục đã có ngân sách.', budgetOf: '{used} / {budget}', budgetAmount: 'Số tiền mỗi tháng', budgetSave: 'Lưu', budgetRemove: 'Bỏ', budgetSure: 'Bỏ ngân sách này?', budgetSaved: 'Đã lưu ngân sách.', budgetRemoved: 'Đã bỏ ngân sách.', budgetNeed: 'Hãy nhập số tiền lớn hơn 0.', billsTitle: 'Thanh toán cố định', billsEmpty: 'Chưa có khoản thanh toán cố định. Hãy nói «Netflix trừ 199 mỗi tháng ngày 5».', billAdd: '+ Khoản mới', billNew: 'Khoản thanh toán mới', dueToday: 'Trừ tiền hôm nay', dueTomorrow: 'Trừ tiền ngày mai', dueIn: 'Trừ tiền {d} · sau {n} ngày', paused: 'Tạm dừng', active: 'Đang chạy', name: 'Tên', amount: 'Số tiền (để trống nếu chưa biết)', freq: 'Tần suất', freqMonth: 'Mỗi tháng', freqYear: 'Mỗi năm', freqWeek: 'Mỗi tuần', day: 'Ngày', month: 'Tháng', weekday: 'Thứ', cat: 'Danh mục', lead: 'Báo trước', leadSame: 'ngay trong ngày', lead1: '1 ngày trước', leadN: '{n} ngày trước', hour: 'Giờ báo', auto: 'Ghi vào chi tiêu khi trừ tiền', clamp: 'Tháng không có ngày đó thì trừ vào ngày cuối tháng.', save: 'Lưu', cancel: 'Đóng', del: 'Xoá', sure: 'Xoá khoản này?', saved: 'Đã lưu.', deleted: 'Đã xoá.', needName: 'Hãy đặt tên.', needAmount: 'Số tiền phải là số lớn hơn 0.', max: 'Bạn đã có 60 khoản. Xoá một khoản để thêm khoản khác.', invalid: 'Không lưu được. Hãy kiểm tra lại.', privacy: 'Capri không đọc ngân hàng của bạn. Chỉ lưu những gì bạn nhập, trên chiếc điện thoại này.', say: 'Hãy nói: «Netflix trừ 199 mỗi tháng ngày 5»' },
  ja: { title: '支払いと予算', spentLabel: '今月の出費', ofLimit: '上限 {limit} のうち', fixedMonth: '毎月の固定の支払い', others: 'ほかの通貨：{list}', budgetsTitle: '予算', budgetsEmpty: 'まだ予算がないよ。「食費の予算3000」と言うか、ここで追加してね。', budgetAdd: '+ 予算', budgetPick: 'どのカテゴリ？', budgetAll: 'すべてのカテゴリに予算があるよ。', budgetOf: '{used} / {budget}', budgetAmount: '月の金額', budgetSave: '保存', budgetRemove: '外す', budgetSure: 'この予算を外す？', budgetSaved: '予算を保存したよ。', budgetRemoved: '予算を外したよ。', budgetNeed: '0より大きい金額を入れてね。', billsTitle: '固定の支払い', billsEmpty: 'まだ固定の支払いがないよ。「Netflixは毎月5日に199かかる」と言ってね。', billAdd: '+ 新しい支払い', billNew: '新しい支払い', dueToday: '今日引き落とし', dueTomorrow: '明日引き落とし', dueIn: '{d}に引き落とし · {n}日後', paused: '停止中', active: '有効', name: '名前', amount: '金額（わからなければ空欄）', freq: '頻度', freqMonth: '毎月', freqYear: '毎年', freqWeek: '毎週', day: '日', month: '月', weekday: '曜日', cat: 'カテゴリ', lead: '知らせる', leadSame: '当日', lead1: '1日前', leadN: '{n}日前', hour: '知らせる時刻', auto: '引き落としの日に出費にも記録', clamp: '月にその日がなければ月末に引き落としになるよ。', save: '保存', cancel: '閉じる', del: '削除', sure: 'この支払いを削除する？', saved: '保存したよ。', deleted: '削除したよ。', needName: '名前をつけてね。', needAmount: '金額は0より大きい数字にしてね。', max: '支払いは60件までだよ。1つ削除してから追加してね。', invalid: '保存できなかったよ。内容を確認してね。', privacy: 'Capriは銀行を読まないよ。この端末に、あなたが入力したものだけを保存するよ。', say: '「Netflixは毎月5日に199かかる」と言ってね' },
  de: { title: 'Zahlungen und Budget', spentLabel: 'Diesen Monat ausgegeben', ofLimit: 'von deinem Limit {limit}', fixedMonth: 'Feste Zahlungen im Monat', others: 'Andere Währungen: {list}', budgetsTitle: 'Budgets', budgetsEmpty: 'Noch keine Budgets. Sag „Essensbudget 3000“ oder leg hier eins an.', budgetAdd: '+ Budget', budgetPick: 'Welche Kategorie?', budgetAll: 'Jede Kategorie hat schon ein Budget.', budgetOf: '{used} von {budget}', budgetAmount: 'Betrag im Monat', budgetSave: 'Speichern', budgetRemove: 'Entfernen', budgetSure: 'Dieses Budget entfernen?', budgetSaved: 'Budget gespeichert.', budgetRemoved: 'Budget entfernt.', budgetNeed: 'Gib einen Betrag über null ein.', billsTitle: 'Feste Zahlungen', billsEmpty: 'Noch keine festen Zahlungen. Sag „Netflix kostet jeden Monat am 5. 199“.', billAdd: '+ Neue Zahlung', billNew: 'Neue Zahlung', dueToday: 'Heute fällig', dueTomorrow: 'Morgen fällig', dueIn: 'Fällig {d} · in {n} Tagen', paused: 'Pausiert', active: 'Aktiv', name: 'Name', amount: 'Betrag (leer, wenn du ihn nicht kennst)', freq: 'Häufigkeit', freqMonth: 'Jeden Monat', freqYear: 'Jedes Jahr', freqWeek: 'Jede Woche', day: 'Tag', month: 'Monat', weekday: 'Wochentag', cat: 'Kategorie', lead: 'Erinnern', leadSame: 'am selben Tag', lead1: '1 Tag vorher', leadN: '{n} Tage vorher', hour: 'Uhrzeit der Erinnerung', auto: 'Am Abbuchungstag in meine Ausgaben eintragen', clamp: 'Hat der Monat diesen Tag nicht, wird am letzten Tag abgebucht.', save: 'Speichern', cancel: 'Schließen', del: 'Löschen', sure: 'Diese Zahlung löschen?', saved: 'Gespeichert.', deleted: 'Gelöscht.', needName: 'Gib ihr einen Namen.', needAmount: 'Der Betrag muss eine Zahl über null sein.', max: 'Du hast schon 60 Zahlungen. Lösche eine, um eine neue hinzuzufügen.', invalid: 'Konnte nicht gespeichert werden. Prüf die Angaben.', privacy: 'Capri liest dein Bankkonto nicht. Sie speichert nur, was du eingibst, auf diesem Handy.', say: 'Sag: „Netflix kostet jeden Monat am 5. 199“' },
  it: { title: 'Pagamenti e budget', spentLabel: 'Speso questo mese', ofLimit: 'sul tuo limite di {limit}', fixedMonth: 'Pagamenti fissi al mese', others: 'Altre valute: {list}', budgetsTitle: 'Budget', budgetsEmpty: 'Non hai ancora budget. Di’ «budget cibo 3000» o aggiungine uno qui.', budgetAdd: '+ Budget', budgetPick: 'Quale categoria?', budgetAll: 'Ogni categoria ha già un budget.', budgetOf: '{used} di {budget}', budgetAmount: 'Importo al mese', budgetSave: 'Salva', budgetRemove: 'Rimuovi', budgetSure: 'Rimuovere questo budget?', budgetSaved: 'Budget salvato.', budgetRemoved: 'Budget rimosso.', budgetNeed: 'Inserisci un importo maggiore di zero.', billsTitle: 'Pagamenti fissi', billsEmpty: 'Non hai ancora pagamenti fissi. Di’ «Netflix costa 199 ogni mese il giorno 5».', billAdd: '+ Nuovo pagamento', billNew: 'Nuovo pagamento', dueToday: 'Addebito oggi', dueTomorrow: 'Addebito domani', dueIn: 'Addebito {d} · tra {n} giorni', paused: 'In pausa', active: 'Attivo', name: 'Nome', amount: 'Importo (vuoto se non lo sai)', freq: 'Frequenza', freqMonth: 'Ogni mese', freqYear: 'Ogni anno', freqWeek: 'Ogni settimana', day: 'Giorno', month: 'Mese', weekday: 'Giorno della settimana', cat: 'Categoria', lead: 'Avvisami', leadSame: 'lo stesso giorno', lead1: '1 giorno prima', leadN: '{n} giorni prima', hour: 'Ora dell’avviso', auto: 'Segnalo nelle mie spese quando addebitano', clamp: 'Se il mese non ha quel giorno, addebita l’ultimo giorno.', save: 'Salva', cancel: 'Chiudi', del: 'Elimina', sure: 'Eliminare questo pagamento?', saved: 'Salvato.', deleted: 'Eliminato.', needName: 'Dagli un nome.', needAmount: 'L’importo deve essere un numero maggiore di zero.', max: 'Hai già 60 pagamenti. Eliminane uno per aggiungerne un altro.', invalid: 'Non sono riuscita a salvarlo. Controlla i dati.', privacy: 'Capri non legge la tua banca. Tiene solo ciò che scrivi, su questo telefono.', say: 'Di’: «Netflix costa 199 ogni mese il giorno 5»' },
};
const W = I18N[lang];
const MAX_BILLS = 60;
const LEADS = [0, 1, 2, 3, 7];
const FREQS = ['month', 'year', 'week'];

const $ = (s) => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const tpl = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ''));
const fmtNum = (n) => { try { return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n); } catch { return String(n); } };
const fmtMoney = (n, cur) => money(n, cur || own, locale);
const monthName = (m) => { try { return new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2026, m - 1, 1)); } catch { return String(m); } };
const dayName = (dow) => { try { return new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(2026, 0, 4 + dow)); } catch { return String(dow); } }; // 4 Jan 2026 was a Sunday
const dayText = (rep, key) => {
  const y = Math.floor(key / 10000), m = Math.floor(key / 100) % 100, d = key % 100;
  try { return new Intl.DateTimeFormat(locale, rep?.k === 'week' ? { weekday: 'long' } : { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d)); } catch { return String(d); }
};
const notice = (text) => { $('#notice').textContent = text; };

// the phone's copy: bills.js keeps it, and the app's warnings get the same list (Bills.kt) when this page says so
let list = loadBills();
let book = loadBook();
let own = book.currency || defaultCurrency(nav, lang);
let editing = '';   // 'b:<category>' a budget, 'p:<id>' a payment, 'new' a payment being made
let draft = null;   // the payment being made (editing === 'new')
let chooserOpen = false;

const commitBills = () => {
  try { saveBills(list); } catch { /* full or private: this visit keeps its list */ }
  try { bridge?.billsSync?.(JSON.stringify(list)); } catch { /* the app keeps its copy from the next visit */ }
};
const budgetsNow = () => (book.budgets && typeof book.budgets === 'object' ? book.budgets : {});

/** A typed amount: null when empty (not known), NaN when it isn't a number, else the number. «1,800» and «199,50» both read. */
function amountOf(raw) {
  const t = String(raw ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  const n = Number(t.replace(/,(?=\d{3}(?!\d))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

/** Two taps delete (a system dialog may not show in this page): the first asks, a second within 4 seconds deletes. */
function twoTap(btn, sure, done) {
  let at = 0;
  btn.addEventListener('click', () => {
    if (Date.now() - at > 4000) { at = Date.now(); btn.textContent = sure; notice(sure); return; }
    done();
  });
}

function select(opts, value) {
  const s = document.createElement('select');
  for (const [v, t] of opts) { const o = el('option', '', t); o.value = String(v); s.append(o); }
  s.value = String(value);
  return s;
}

function field(text, control) {
  const wrap = el(control.tagName === 'DIV' ? 'div' : 'label', 'field');
  wrap.append(el('span', '', text), control);
  return wrap;
}

// ---- the summary: this month's spending, the limit, the fixed payments per month
function renderSummary(now) {
  const t = totals(book, own, 'month', null, now);
  $('#spent').textContent = fmtMoney(t.total);
  const lim = Number(book.limit) > 0 ? Number(book.limit) : 0;
  $('#limitBar').hidden = !lim;
  $('#limitLine').textContent = lim ? tpl(W.ofLimit, { limit: fmtMoney(lim) }) : '';
  const bar = $('#limitFill');
  const share = lim ? t.total / lim : 0;
  bar.style.transform = `scaleX(${Math.min(Math.max(share, 0), 1)})`;
  bar.className = `fill ${share > 1 ? 'over' : share >= 0.8 ? 'near' : ''}`;
  const est = monthlyEstimate(list, own);
  $('#fixedMonth').textContent = fmtMoney(est.total);
  const others = Object.entries(est.others || {}).map(([c, v]) => fmtMoney(v, c)).join(' · ');
  $('#others').textContent = others ? tpl(W.others, { list: others }) : '';
}

// ---- budgets by category
function budgetItem(r) {
  const key = `b:${r.cat}`;
  const item = el('div', 'item');
  const head = el('button', 'head');
  head.type = 'button';
  head.setAttribute('aria-expanded', String(editing === key));
  const line = el('span', 'line');
  const figs = el('span', 'figs');
  figs.append(el('span', 'figure', tpl(W.budgetOf, { used: fmtNum(r.used), budget: fmtNum(r.budget) })), el('span', 'pct', `${Math.round(r.pct)}%`));
  line.append(el('span', 'name', catName(lang, r.cat)), figs);
  const track = el('span', 'track');
  const bar = el('span', `fill ${r.state}`);
  bar.style.transform = `scaleX(${Math.min(Math.max(r.pct / 100, 0), 1)})`;
  track.append(bar);
  head.append(line, track);
  head.addEventListener('click', () => { editing = editing === key ? '' : key; render(); });
  item.append(head);
  if (editing === key) item.append(budgetEditor(r.cat, r.budget));
  return item;
}

function budgetEditor(cat, current) {
  const box = el('div', 'editor');
  const input = document.createElement('input');
  input.type = 'text';
  input.inputMode = 'decimal';
  input.autocomplete = 'off';
  input.value = current > 0 ? String(current) : '';
  const actions = el('div', 'actions');
  const save = el('button', 'btn primary', W.budgetSave);
  save.type = 'button';
  save.addEventListener('click', () => {
    const n = amountOf(input.value);
    if (!(n > 0)) return notice(W.budgetNeed);
    book = { ...book, budgets: { ...budgetsNow(), [cat]: n } };
    saveBook(book);
    editing = '';
    notice(W.budgetSaved);
    render();
  });
  const close = el('button', 'btn', W.cancel);
  close.type = 'button';
  close.addEventListener('click', () => { editing = ''; render(); });
  actions.append(save, close);
  if (current > 0) {
    const del = el('button', 'btn danger', W.budgetRemove);
    del.type = 'button';
    twoTap(del, W.budgetSure, () => {
      const next = { ...budgetsNow() };
      delete next[cat];
      book = { ...book, budgets: next };
      saveBook(book);
      editing = '';
      notice(W.budgetRemoved);
      render();
    });
    actions.append(del);
  }
  box.append(field(W.budgetAmount, input), actions);
  return box;
}

function renderBudgets(now) {
  const budgets = budgetsNow();
  const states = new Map(budgetState(book, own, now).map((r) => [r.cat, r]));
  const rows = CATS.filter((c) => Number(budgets[c]) > 0)
    .map((c) => states.get(c) || { cat: c, budget: Number(budgets[c]), used: 0, pct: 0, state: 'ok' });
  $('#budgets').replaceChildren(...rows.map(budgetItem));
  $('#budgetEmpty').hidden = rows.length > 0;
  $('#budgetEmpty').textContent = rows.length ? '' : W.budgetsEmpty;
  const free = CATS.filter((c) => !(Number(budgets[c]) > 0));
  $('#budgetAdd').setAttribute('aria-expanded', String(chooserOpen));
  const chooser = $('#chooser');
  const title = $('#chooseTitle');
  title.hidden = !chooserOpen;
  chooser.hidden = !chooserOpen || free.length === 0;
  title.textContent = free.length ? W.budgetPick : W.budgetAll;
  chooser.replaceChildren(...free.map((c) => {
    const b = el('button', 'opt', `+ ${catName(lang, c)}`);
    b.type = 'button';
    b.addEventListener('click', () => { chooserOpen = false; editing = `b:${c}`; render(); });
    return b;
  }));
  const cat = editing.startsWith('b:') ? editing.slice(2) : '';
  $('#newBudget').replaceChildren(cat && !(Number(budgets[cat]) > 0) ? budgetEditor(cat, 0) : document.createTextNode(''));
}

// ---- fixed payments
function dueText(b, u) {
  if (u.left === 0) return W.dueToday;
  if (u.left === 1) return W.dueTomorrow;
  return tpl(W.dueIn, { d: dayText(b.rep, u.key), n: u.left });
}

function billItem(b, u) {
  const key = `p:${b.id}`;
  const item = el('div', 'item');
  const head = el('button', 'head');
  head.type = 'button';
  head.setAttribute('aria-expanded', String(editing === key));
  const line = el('span', 'line');
  line.append(el('span', 'name', b.name), el('span', 'figure', b.amount == null ? '—' : fmtMoney(b.amount, b.cur)));
  const meta = el('span', 'meta');
  if (b.paused) meta.textContent = W.paused;
  else if (u) {
    meta.textContent = dueText(b, u);
    if (u.left === 0) meta.classList.add('hot');
    else if (u.left <= 3) meta.classList.add('soon');
  } else meta.textContent = '—';
  head.append(line, meta);
  head.addEventListener('click', () => { editing = editing === key ? '' : key; render(); });
  const sub = el('div', 'sub');
  const sw = el('label', 'switch');
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.setAttribute('role', 'switch');
  toggle.checked = !b.paused;
  toggle.addEventListener('change', () => { b.paused = !toggle.checked; commitBills(); render(); });
  sw.append(toggle, el('span', '', b.paused ? W.paused : W.active));
  sub.append(sw);
  item.append(head, sub);
  if (editing === key) item.append(billEditor(b, false));
  return item;
}

function leadOptions(cur) {
  const set = [...new Set([...LEADS, cur])].sort((x, y) => x - y);
  return set.map((n) => [n, n === 0 ? W.leadSame : n === 1 ? W.lead1 : tpl(W.leadN, { n })]);
}

function billEditor(b, isNew) {
  const box = el('div', 'editor');
  const rep = b.rep || { k: 'month', d: 1 };
  const name = document.createElement('input');
  name.type = 'text';
  name.maxLength = 40;
  name.autocomplete = 'off';
  name.value = b.name || '';
  const amount = document.createElement('input');
  amount.type = 'text';
  amount.inputMode = 'decimal';
  amount.autocomplete = 'off';
  amount.value = b.amount == null ? '' : String(b.amount);
  const freq = select(FREQS.map((k) => [k, { month: W.freqMonth, year: W.freqYear, week: W.freqWeek }[k]]), rep.k);
  const day = select(Array.from({ length: 31 }, (_, i) => [i + 1, String(i + 1)]), rep.d || 1);
  const month = select(Array.from({ length: 12 }, (_, i) => [i + 1, monthName(i + 1)]), rep.mo || 1);
  const weekday = select(Array.from({ length: 7 }, (_, i) => [i, dayName(i)]), Number.isInteger(rep.dow) ? rep.dow : 1);
  const lead = select(leadOptions(Number.isInteger(b.lead) ? b.lead : 1), Number.isInteger(b.lead) ? b.lead : 1);
  const hour = select(Array.from({ length: 24 }, (_, h) => [h, `${String(h).padStart(2, '0')}:00`]), Number.isInteger(b.h) ? b.h : 9);
  const auto = document.createElement('input');
  auto.type = 'checkbox';
  auto.setAttribute('role', 'switch');
  auto.checked = b.auto !== false;
  let cat = CATS.includes(b.cat) ? b.cat : 'bills';
  const chips = el('div', 'opts');
  chips.setAttribute('role', 'group');
  const catButtons = CATS.map((c) => {
    const btn = el('button', 'opt', catName(lang, c));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(c === cat));
    btn.addEventListener('click', () => {
      cat = c;
      catButtons.forEach((x, i) => x.setAttribute('aria-pressed', String(CATS[i] === cat)));
    });
    return btn;
  });
  chips.append(...catButtons);
  const dayField = field(W.day, day);
  const monthField = field(W.month, month);
  const weekField = field(W.weekday, weekday);
  const sync = () => {
    const k = freq.value;
    dayField.hidden = k === 'week';
    monthField.hidden = k !== 'year';
    weekField.hidden = k !== 'week';
  };
  freq.addEventListener('change', sync);
  sync();
  const actions = el('div', 'actions');
  const save = el('button', 'btn primary', W.save);
  save.type = 'button';
  save.addEventListener('click', () => {
    const nm = name.value.trim().slice(0, 40);
    if (!nm) return notice(W.needName);
    const amt = amountOf(amount.value);
    if (Number.isNaN(amt) || (amt !== null && !(amt > 0))) return notice(W.needAmount);
    const k = freq.value;
    const r = k === 'week' ? { k, dow: Number(weekday.value) } : k === 'year' ? { k, mo: Number(month.value), d: Number(day.value) } : { k, d: Number(day.value) };
    const clean = normalize({ ...b, name: nm, amount: amt, cur: b.cur || own, cat, rep: r, lead: Number(lead.value), h: Number(hour.value), auto: auto.checked });
    if (!clean) return notice(W.invalid);
    if (isNew) {
      if (list.length >= MAX_BILLS) return notice(W.max);
      list = [...list, clean];
      draft = null;
    } else list = list.map((x) => (x.id === b.id ? clean : x));
    commitBills();
    editing = '';
    notice(W.saved);
    render();
  });
  const close = el('button', 'btn', W.cancel);
  close.type = 'button';
  close.addEventListener('click', () => { editing = ''; draft = null; render(); });
  actions.append(save, close);
  if (!isNew) {
    const del = el('button', 'btn danger', W.del);
    del.type = 'button';
    twoTap(del, W.sure, () => {
      list = list.filter((x) => x.id !== b.id);
      commitBills();
      editing = '';
      notice(W.deleted);
      render();
    });
    actions.append(del);
  }
  const sw = el('label', 'switch');
  sw.append(auto, el('span', '', W.auto));
  box.append(
    field(W.name, name),
    field(W.amount, amount),
    field(W.freq, freq),
    el('p', 'muted hint', W.clamp),
    dayField, monthField, weekField,
    field(W.cat, chips),
    field(W.lead, lead),
    field(W.hour, hour),
    sw,
    actions,
  );
  return box;
}

function renderBills(now) {
  const nextOf = new Map();
  for (const u of upcoming(list, now, 400)) if (!nextOf.has(u.bill.id)) nextOf.set(u.bill.id, u);
  const order = list.map((b, i) => ({ b, i, u: nextOf.get(b.id) }));
  order.sort((x, y) => {
    const kx = x.u ? x.u.key : Infinity;
    const ky = y.u ? y.u.key : Infinity;
    return kx < ky ? -1 : kx > ky ? 1 : x.i - y.i;
  });
  $('#bills').replaceChildren(...order.map(({ b, u }) => billItem(b, u)));
  $('#billsEmpty').hidden = list.length > 0;
  $('#billsEmpty').textContent = list.length ? '' : W.billsEmpty;
  $('#billAdd').disabled = list.length >= MAX_BILLS;
  $('#newBill').replaceChildren(editing === 'new' && draft ? billEditor(draft, true) : document.createTextNode(''));
}

function render() {
  const now = Date.now();
  renderSummary(now);
  renderBudgets(now);
  renderBills(now);
}

// ---- the page
$('#title').textContent = W.title;
$('#spentLabel').textContent = W.spentLabel;
$('#fixedLabel').textContent = W.fixedMonth;
$('#budgetsTitle').textContent = W.budgetsTitle;
$('#budgetAdd').textContent = W.budgetAdd;
$('#billsTitle').textContent = W.billsTitle;
$('#billAdd').textContent = W.billAdd;
$('#privacy').textContent = W.privacy;
$('#say').textContent = W.say;
document.documentElement.lang = lang;
document.title = W.title;

$('#budgetAdd').addEventListener('click', () => { chooserOpen = !chooserOpen; render(); });
$('#billAdd').addEventListener('click', () => {
  if (list.length >= MAX_BILLS) return notice(W.max);
  draft = newBill({ name: '', amount: null, cur: own, cat: 'bills', rep: { k: 'month', d: new Date().getDate() }, lead: 1, h: 9, auto: true }, Date.now());
  editing = 'new';
  render();
  $('#newBill input')?.focus();
});
$('#back').addEventListener('click', () => { if (bridge?.done) bridge.done(); else history.back(); });

bridge?.billsSync?.(JSON.stringify(list)); // the app's copy matches this list from the start
render();
