export interface TunisiaCity {
  id: string;
  name: { tn: string; fr: string; en: string };
  apiCity: string;
  lat: number;
  lon: number;
}

export const TUNISIA_CITIES: TunisiaCity[] = [
  { id: 'tunis', name: { tn: 'تونس العاصمة', fr: 'Tunis', en: 'Tunis' }, apiCity: 'Tunis', lat: 36.8065, lon: 10.1815 },
  { id: 'sfax', name: { tn: 'صفاقس', fr: 'Sfax', en: 'Sfax' }, apiCity: 'Sfax', lat: 34.7406, lon: 10.7603 },
  { id: 'sousse', name: { tn: 'سوسة', fr: 'Sousse', en: 'Sousse' }, apiCity: 'Sousse', lat: 35.8256, lon: 10.6369 },
  { id: 'nabeul', name: { tn: 'نابل', fr: 'Nabeul', en: 'Nabeul' }, apiCity: 'Nabeul', lat: 36.4561, lon: 10.7376 },
  { id: 'bizerte', name: { tn: 'بنزرت', fr: 'Bizerte', en: 'Bizerte' }, apiCity: 'Bizerte', lat: 37.2744, lon: 9.8739 },
  { id: 'kairouan', name: { tn: 'القيروان', fr: 'Kairouan', en: 'Kairouan' }, apiCity: 'Kairouan', lat: 35.6781, lon: 10.0963 },
  { id: 'gabes', name: { tn: 'قابس', fr: 'Gabès', en: 'Gabes' }, apiCity: 'Gabes', lat: 33.8815, lon: 10.0982 },
  { id: 'monastir', name: { tn: 'المنستير', fr: 'Monastir', en: 'Monastir' }, apiCity: 'Monastir', lat: 35.7643, lon: 10.8113 },
  { id: 'djerba', name: { tn: 'جربة', fr: 'Djerba', en: 'Djerba' }, apiCity: 'Houmt Souk', lat: 33.8076, lon: 10.8451 },
  { id: 'beja', name: { tn: 'باجة', fr: 'Béja', en: 'Beja' }, apiCity: 'Beja', lat: 36.7256, lon: 9.1817 },
  { id: 'tozeur', name: { tn: 'توزر', fr: 'Tozeur', en: 'Tozeur' }, apiCity: 'Tozeur', lat: 33.9197, lon: 8.1335 },
  { id: 'gafsa', name: { tn: 'قفصة', fr: 'Gafsa', en: 'Gafsa' }, apiCity: 'Gafsa', lat: 34.425, lon: 8.7842 },
];
