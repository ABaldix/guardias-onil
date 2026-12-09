/* Datos base compartidos por la pantalla y el panel de administración.
   Lo que se guarde en /admin tiene prioridad sobre esto. */
var BASE = {
/* Horario normal de la farmacia. 0 = domingo, 1 = lunes ... 6 = sábado */
HORARIO: {1:[["09:00","14:00"],["17:00","20:00"]],2:[["09:00","14:00"],["17:00","20:00"]],3:[["09:00","14:00"],["17:00","20:00"]],
  4:[["09:00","14:00"],["17:00","20:00"]],5:[["09:00","14:00"],["17:00","20:00"]],6:[["09:00","13:30"]],0:[]},
/* Días que la farmacia cierra aunque sea laborable */
FESTIVOS: ["2026-12-08","2026-12-25",
  /* 2027, del calendario de guardias Castalla-Onil */
  "2027-01-01","2027-01-06","2027-03-19","2027-03-26","2027-03-29","2027-05-01",
  "2027-10-09","2027-10-12","2027-11-01","2027-12-06","2027-12-08","2027-12-25"],
/* Nº de farmacia del Colegio → letra */
NUM: {"110394":"a","110027":"b","100797":"c","100809":"d","110707":"e","120061":"f","120319":"g"},
FARMACIAS: {
  a:{nombre:"Farmacia Mónica Vicent Martí", dir:"C/ Alcoy, 1", pueblo:"Onil", tel:"965 56 50 97"},
  b:{nombre:"Farmàcia de Dalt", dir:"Av. Constitución, 17-21", pueblo:"Onil", tel:"965 56 40 59"},
  c:{nombre:"Farmacia La Paz", dir:"Avda. de la Paz, 36", pueblo:"Onil", tel:"965 56 40 94"},
  d:{nombre:"Farmacia Francisca Miralles", dir:"Av. de Onil, 58-60", pueblo:"Castalla", tel:"966 28 42 48"},
  e:{nombre:"Farmacia Sant Roc", dir:"Av. de la Constitución, 71", pueblo:"Castalla", tel:"965 56 02 48"},
  f:{nombre:"Farmacia Eva Alonso", dir:"Travesía Cuatro Caminos, 12", pueblo:"Castalla", tel:"965 56 00 57"},
  g:{nombre:"Farmacia Carrillo", dir:"C/ Convento, 18", pueblo:"Castalla", tel:"965 56 07 39"}
}
};
