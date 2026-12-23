// Alimentos sin codigo de barras. Valores medios orientativos por 100 g de parte comestible.
// [nombre, kcal, proteina, hidratos, azucares, grasa, saturadas, fibra, sal, unidad habitual en g]
const R = `Arroz blanco crudo|360|7|79|0.2|0.6|0.2|1.3|0.01|80
Arroz blanco cocido|130|2.7|28|0.1|0.3|0.1|0.4|0|180
Pasta seca cruda|355|12.5|71|3|1.5|0.3|3|0.01|80
Pasta cocida|157|5.8|31|0.6|0.9|0.2|1.8|0|200
Avena en copos|372|13.5|59|1|7|1.3|10|0.01|50
Pan blanco de barra|265|8.5|53|2.5|1.6|0.4|2.7|1.2|50
Pan integral|247|11|41|4|3.4|0.7|7|1.1|40
Patata cruda|77|2|17|0.8|0.1|0|2.2|0.02|200
Patata cocida|86|1.7|20|0.9|0.1|0|1.8|0.01|200
Boniato cocido|76|1.4|18|5.7|0.1|0|2.5|0.07|180
Lentejas cocidas|116|9|20|1.8|0.4|0.1|7.9|0|200
Lentejas secas|352|24|63|2|1.1|0.2|11|0.02|70
Garbanzos cocidos|164|8.9|27|4.8|2.6|0.3|7.6|0.02|200
Alubias blancas cocidas|139|9.7|25|0.3|0.4|0.1|6.3|0.02|200
Pechuga de pollo cruda|120|22.5|0|0|2.6|0.6|0|0.11|150
Pechuga de pollo a la plancha|165|31|0|0|3.6|1|0|0.19|130
Muslo de pollo sin piel crudo|121|19.7|0|0|4.1|1|0|0.24|150
Pechuga de pavo cruda|114|23.7|0|0|1.5|0.3|0|0.28|150
Ternera magra cruda|131|21.5|0|0|5|2|0|0.14|150
Carne picada de ternera 10 % grasa cruda|176|20|0|0|10|4|0|0.17|150
Lomo de cerdo crudo|143|21.4|0|0|5.7|1.9|0|0.13|120
Jamón serrano|241|31|0.5|0|13|4.5|0|4.5|40
Salmón crudo|208|20.4|0|0|13.4|3.1|0|0.15|150
Merluza cruda|80|17|0|0|1.3|0.3|0|0.2|150
Atún fresco crudo|144|23.3|0|0|4.9|1.3|0|0.1|150
Gambas crudas|85|20|0|0|0.5|0.1|0|0.3|120
Huevo entero|143|12.6|0.7|0.4|9.5|3.1|0|0.36|55
Clara de huevo|52|10.9|0.7|0.7|0.2|0|0|0.42|33
Leche entera|63|3.1|4.7|4.7|3.6|2.3|0|0.13|250
Leche semidesnatada|46|3.2|4.8|4.8|1.6|1.1|0|0.13|250
Leche desnatada|35|3.4|4.9|4.9|0.2|0.1|0|0.13|250
Yogur natural|61|3.5|4.7|4.7|3.3|2.1|0|0.12|125
Queso fresco batido 0 %|46|8|3.5|3.5|0.1|0.1|0|0.1|250
Queso curado|404|25|1.3|0.5|33|21|0|1.7|30
Plátano|89|1.1|20|12|0.3|0.1|2.6|0|120
Manzana|52|0.3|11.4|10.4|0.2|0|2.4|0|180
Naranja|47|0.9|9.4|9.4|0.1|0|2.4|0|180
Mandarina|53|0.8|11.5|10.6|0.3|0|1.8|0|80
Pera|57|0.4|12|9.8|0.1|0|3.1|0|170
Uvas|69|0.7|17|15.5|0.2|0.1|0.9|0|150
Fresas|32|0.7|5.7|4.9|0.3|0|2|0|150
Kiwi|61|1.1|11.7|9|0.5|0|3|0|75
Sandía|30|0.6|7.2|6.2|0.2|0|0.4|0|300
Aguacate|160|2|1.8|0.7|14.7|2.1|6.7|0.02|100
Tomate|18|0.9|2.7|2.6|0.2|0|1.2|0.01|120
Lechuga|15|1.4|1.6|0.8|0.2|0|1.3|0.07|60
Cebolla|40|1.1|7.6|4.2|0.1|0|1.7|0.01|100
Pimiento rojo|31|1|3.9|4.2|0.3|0|2.1|0.01|120
Zanahoria|41|0.9|6.8|4.7|0.2|0|2.8|0.17|80
Brócoli|34|2.8|4|1.7|0.4|0|2.6|0.08|200
Calabacín|17|1.2|2.1|2.5|0.3|0.1|1|0.02|200
Espinacas|23|2.9|1.4|0.4|0.4|0.1|2.2|0.2|150
Judías verdes|31|1.8|4.3|3.3|0.2|0.1|2.7|0.02|200
Champiñones|22|3.1|2.3|2|0.3|0.1|1|0.01|150
Aceite de oliva|884|0|0|0|100|14|0|0|10
Mantequilla|717|0.9|0.1|0.1|81|51|0|0.03|10
Azúcar|400|0|100|100|0|0|0|0|5
Miel|304|0.3|82|82|0|0|0.2|0.01|20
Almendras|579|21|9|4.4|50|3.8|12.5|0|30
Nueces|654|15|7|2.6|65|6.1|6.7|0|30
Cacahuetes|567|26|7.6|4.7|49|6.8|8.5|0.05|30
Crema de cacahuete|598|25|14|6|50|8|6|0.05|20
Proteína whey en polvo|390|78|7|6|6|3.5|0|0.5|30
Café solo|2|0.1|0|0|0|0|0|0|50
Cerveza|43|0.5|3.6|0|0|0|0|0.01|330
Vino tinto|85|0.1|2.6|0.6|0|0|0|0.01|150`;
export const GENERIC = R.split('\n').map((l, i) => {
  const [name, ...v] = l.split('|'), [kcal, protein, carbs, sugars, fat, satfat, fiber, salt, serving] = v.map(Number);
  return { id: 'gen-' + i, name, brand: '', per100: { kcal, protein, carbs, sugars, fat, satfat, fiber, salt }, serving, unit: /^(Leche|Café|Cerveza|Vino)/.test(name) ? 'ml' : 'g', pack: null, source: 'gen' };
});
