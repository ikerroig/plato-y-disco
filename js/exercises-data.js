// tipo: kg = peso y repeticiones · bw = peso corporal (lastre opcional) · t = tiempo · c = cardio
const R = {
  Pecho: 'Press de banca|Press de banca con mancuernas|Press inclinado con barra|Press inclinado con mancuernas|Press de pecho en máquina|Aperturas en contractora|Cruce de poleas|Fondos en paralelas:bw|Flexiones:bw',
  Espalda: 'Dominadas:bw|Jalón al pecho|Remo con barra|Remo con mancuerna|Remo en polea baja|Remo en máquina|Remo en barra T|Pullover en polea|Peso muerto|Hiperextensiones:bw',
  Hombro: 'Press militar con barra|Press de hombro con mancuernas|Press de hombro en máquina|Elevaciones laterales|Elevaciones laterales en polea|Pájaros con mancuernas|Face pull|Encogimientos',
  Bíceps: 'Curl con barra|Curl con mancuernas|Curl martillo|Curl inclinado|Curl en banco Scott|Curl en polea',
  Tríceps: 'Extensión de tríceps en polea|Extensión por encima de la cabeza|Press francés|Press de banca cerrado|Patada de tríceps',
  Cuádriceps: 'Sentadilla con barra|Sentadilla frontal|Sentadilla hack|Prensa de piernas|Extensión de cuádriceps|Zancadas con mancuernas|Sentadilla búlgara|Sentadilla goblet',
  'Isquios y glúteo': 'Peso muerto rumano|Curl femoral tumbado|Curl femoral sentado|Hip thrust|Abducción de cadera|Aducción de cadera|Patada de glúteo en polea',
  Gemelo: 'Gemelo de pie|Gemelo sentado|Gemelo en prensa',
  Abdomen: 'Plancha:t|Crunch:bw|Crunch en polea|Elevación de piernas:bw|Rueda abdominal:bw|Plancha lateral:t',
  Cardio: 'Cinta de correr:c|Bicicleta estática:c|Elíptica:c|Remo ergómetro:c|Correr al aire libre:c|Escaladora:c',
};
export const MUSCLES = Object.keys(R);
// El id sale del nombre, asi que renombrar un ejercicio de la lista rompe su historial.
export const BASE = MUSCLES.flatMap(muscle => R[muscle].split('|').map(s => {
  const [name, type = 'kg'] = s.split(':');
  return { id: 'b:' + name, name, muscle, type };
}));
const e = (n, sets, reps, rest = 90) => ({ n, sets, reps, rest });
export const TEMPLATES = [
  { name: 'Empuje', ex: [e('Press de banca', 4, 8, 150), e('Press inclinado con mancuernas', 3, 10, 120), e('Press militar con barra', 3, 8, 120), e('Elevaciones laterales', 3, 15, 60), e('Extensión de tríceps en polea', 3, 12, 60)] },
  { name: 'Tirón', ex: [e('Dominadas', 4, 8, 150), e('Remo con barra', 3, 10, 120), e('Jalón al pecho', 3, 10), e('Face pull', 3, 15, 60), e('Curl con barra', 3, 12, 60)] },
  { name: 'Pierna', ex: [e('Sentadilla con barra', 4, 8, 180), e('Peso muerto rumano', 3, 10, 150), e('Prensa de piernas', 3, 12, 120), e('Curl femoral tumbado', 3, 12), e('Gemelo de pie', 4, 15, 60)] },
];
