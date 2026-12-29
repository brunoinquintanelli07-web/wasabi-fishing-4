const number = new Intl.NumberFormat("es-UY");
const kilos = new Intl.NumberFormat("es-UY", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** Fixed zone: the server runs in UTC and must print the same as the browser. */
const date = new Intl.DateTimeFormat("es-UY", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Montevideo",
});

export const formatPoints = (points: number) =>
  `${number.format(points)} ${points === 1 ? "punto" : "puntos"}`;

export const formatCoins = (coins: number) =>
  `${number.format(coins)} ${coins === 1 ? "moneda" : "monedas"}`;

export const formatWeight = (grams: number) =>
  grams < 1000 ? `${grams} g` : `${kilos.format(grams / 1000)} kg`;

export const formatDate = (iso: string) => date.format(new Date(iso));
