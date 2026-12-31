// Fechas de recordatorios en los 9 idiomas, contra la fecha exacta esperada (hoy = miércoles 23-dic-2026 10:00, para cubrir el cambio de año).
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window = globalThis.window || { dev: {} };
const R = await import('../../app/src/main/assets/capri/src/renderer/js/reminders.js');
const now = new Date(2026, 11, 23, 10, 0, 0).getTime();
const D = (y, mo, d, h, mi = 0) => new Date(y, mo - 1, d, h, mi, 0).getTime();
const T=[
['es','recuérdame mañana a las 8 llamar a Ana',D(2026,12,24,8)],
['es','recuérdame pasado mañana a las 9 de la mañana llamar a Ana',D(2026,12,25,9)],
['es','recuérdame el viernes a las 3 de la tarde la junta',D(2026,12,25,15)],
['es','recuérdame el lunes a las 9 de la mañana ir al doctor',D(2026,12,28,9)],
['es','recuérdame el próximo viernes a las 4 de la tarde llamar',D(2026,12,25,16)],
['es','recuérdame el 15 a las 10 de la mañana pagar la renta',D(2027,1,15,10)],
['es','recuérdame el 5 de enero a las 9 de la mañana renovar el seguro',D(2027,1,5,9)],
['es','recuérdame a fin de mes a las 5 de la tarde pagar la luz',D(2026,12,31,17)],
['es','recuérdame el 31 de diciembre a las 11 de la noche brindar',D(2026,12,31,23)],
['es','recuérdame a la medianoche apagar la compu',D(2026,12,24,0)],
['es','recuérdame hoy a las 9 de la noche cenar',D(2026,12,23,21)],
['es','recuérdame mañana a las 6 de la tarde el gym',D(2026,12,24,18)],
['en','remind me tomorrow at 9am to call mom',D(2026,12,24,9)],
['en','remind me the day after tomorrow at 8 am to call mom',D(2026,12,25,8)],
['en','remind me on friday at 3 pm about the meeting',D(2026,12,25,15)],
['en','remind me on january 5th at 9 am to renew',D(2027,1,5,9)],
['en','remind me at the end of the month at 5 pm to pay rent',D(2026,12,31,17)],
['en','remind me next monday at 9 am to call the doctor',D(2026,12,28,9)],
['en','remind me on the 15th at 10 am to pay rent',D(2027,1,15,10)],
['en','remind me at midnight to turn off the pc',D(2026,12,24,0)],
['fr','rappelle-moi demain à 8h d’appeler maman',D(2026,12,24,8)],
['fr','rappelle-moi après-demain à 9h de payer',D(2026,12,25,9)],
['fr','rappelle-moi vendredi à 15h la réunion',D(2026,12,25,15)],
['fr','rappelle-moi le 15 à 10h de payer le loyer',D(2027,1,15,10)],
['fr','rappelle-moi le 5 janvier à 9h de renouveler',D(2027,1,5,9)],
['fr','rappelle-moi à la fin du mois à 17h de payer',D(2026,12,31,17)],
['pt','lembra amanhã às 8 de ligar pra mãe',D(2026,12,24,8)],
['pt','lembra depois de amanhã às 9 de pagar',D(2026,12,25,9)],
['pt','lembra na sexta às 15h da reunião',D(2026,12,25,15)],
['pt','lembra dia 15 às 10h de pagar o aluguel',D(2027,1,15,10)],
['pt','lembra 5 de janeiro às 9h de renovar',D(2027,1,5,9)],
['pt','lembra no fim do mês às 17h de pagar',D(2026,12,31,17)],
['de','erinnere mich morgen um 8 Uhr an Mama anzurufen',D(2026,12,24,8)],
['de','erinnere mich übermorgen um 9 Uhr an die Miete',D(2026,12,25,9)],
['de','erinnere mich am Freitag um 15 Uhr an das Treffen',D(2026,12,25,15)],
['de','erinnere mich am 15. um 10 Uhr an die Miete',D(2027,1,15,10)],
['de','erinnere mich am 5. Januar um 9 Uhr an die Versicherung',D(2027,1,5,9)],
['de','erinnere mich am Ende des Monats um 17 Uhr an die Miete',D(2026,12,31,17)],
['it','ricordami domani alle 8 di chiamare mamma',D(2026,12,24,8)],
['it','ricordami dopodomani alle 9 di pagare',D(2026,12,25,9)],
['it','ricordami venerdì alle 15 la riunione',D(2026,12,25,15)],
['it','ricordami il 15 alle 10 di pagare l’affitto',D(2027,1,15,10)],
['it','ricordami il 5 gennaio alle 9 di rinnovare',D(2027,1,5,9)],
['it','ricordami a fine mese alle 17 di pagare',D(2026,12,31,17)],
['ru','напомни завтра в 8 утра позвонить маме',D(2026,12,24,8)],
['ru','напомни послезавтра в 9 утра оплатить',D(2026,12,25,9)],
['ru','напомни в пятницу в 15:00 встреча',D(2026,12,25,15)],
['ru','напомни 5 января в 9 утра продлить',D(2027,1,5,9)],
['ru','напомни в конце месяца в 17:00 оплатить',D(2026,12,31,17)],
['vi','nhắc tôi ngày mai lúc 8 giờ sáng gọi mẹ',D(2026,12,24,8)],
['vi','nhắc tôi ngày kia lúc 9 giờ sáng thanh toán',D(2026,12,25,9)],
['vi','nhắc tôi thứ sáu lúc 15:00 họp',D(2026,12,25,15)],
['vi','nhắc tôi cuối tháng lúc 5 giờ chiều thanh toán',D(2026,12,31,17)],
['ja','明日の朝8時に電話するようリマインドして',D(2026,12,24,8)],
['ja','明後日の9時に支払いをリマインドして',D(2026,12,25,9)],
['ja','金曜日の15時に会議をリマインドして',D(2026,12,25,15)],
['ja','月末の17時に支払いをリマインドして',D(2026,12,31,17)],
];
for (const [l, t, exp] of T) {
  test(`fecha exacta (${l}): ${t}`, () => {
    const r = R.parseReminder(t, now);
    assert.equal(r && r.at, exp);
  });
}
