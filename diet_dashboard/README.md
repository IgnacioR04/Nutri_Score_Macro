# Dashboard de definición para GitHub Pages

Este proyecto es una web estática pensada para abrirla desde el móvil y ver tu histórico de dieta, proteína, entrenamiento, déficit, peso estimado y evolución mensual.

## Archivos del proyecto

- `index.html` -> estructura de la web
- `styles.css` -> diseño responsive y visual
- `app.js` -> lógica de gráficas, métricas, heatmap y conversor del resumen diario
- `data.json` -> base de datos estática que lee la web
- `raw_history.txt` -> histórico bruto que se usó para construir el JSON
- `build_data.py` -> script para regenerar `data.json` a partir del histórico bruto
- `prompt-diario.txt` -> prompt para pedir a otro chat el formato diario limpio

## Qué incluye esta versión

- histórico cargado de 80 días
- tarjetas resumen
- gráfica de peso real vs peso estimado
- gráfica de porcentaje graso orientativo
- gráfica de calorías con media móvil
- gráfica de proteína con objetivo
- gráfica de déficit / superávit
- gráfica de entrenamiento
- heatmap del histórico
- tarjetas resumen por mes
- tabla de últimos días
- caja para pegar el resumen del día y convertirlo en JSON

## Cómo subirlo a GitHub Pages

1. Crea un repositorio nuevo en GitHub.
2. Sube todos estos archivos a la raíz del repositorio.
3. En GitHub entra en `Settings > Pages`.
4. En `Build and deployment`, selecciona:
   - `Source`: `Deploy from a branch`
   - `Branch`: `main`
   - `Folder`: `/root`
5. Guarda los cambios.
6. GitHub te dará una URL del estilo:
   `https://tuusuario.github.io/tu-repo/`

## Cómo actualizar el histórico cada día

### Método recomendado

1. Usa el texto de `prompt-diario.txt` en tu chat diario.
2. Copia la respuesta limpia.
3. Abre tu web y ve a la sección **Pega aquí el resumen del día**.
4. Pega el texto y pulsa **Convertir a JSON**.
5. Copia el bloque generado.
6. Abre `data.json` en GitHub.
7. Añade ese objeto al final del array `days`.
8. Si ese día tienes peso real, añádelo en el campo `weight_actual_kg`.
9. No hace falta que añadas a mano déficit, peso estimado o porcentaje graso: la web los recalcula automáticamente al cargar.

### Ejemplo de entrada para añadir a `data.json`

```json
{
  "day": 81,
  "date": "2026-04-09",
  "calories": 1780,
  "protein_g": 68,
  "exercise_kcal": 0,
  "training_type": "descanso",
  "alcohol": false,
  "weight_actual_kg": null,
  "notes": "cafe con leche, costilla con patata, gelatina proteica, arroz con leche y pizza casera",
  "summary": "déficit moderado",
  "flags": {
    "parsed_from_text": true
  }
}
```

## Importante sobre esta versión

- Es una web estática. No guarda datos desde el propio navegador.
- La caja de pegado convierte texto a JSON, pero luego tienes que actualizar `data.json` manualmente.
- El peso estimado está calibrado para que el histórico encaje con pasar de 86.5 kg a 81.5 kg en 80 días.
- El porcentaje graso es orientativo, no una medición clínica.
- Como no había fechas exactas en el histórico original, se ha supuesto que el Día 80 corresponde al `2026-04-08`.

## Regenerar `data.json`

Si quieres rehacer el JSON desde el histórico bruto:

```bash
python build_data.py
```

Eso volverá a generar `data.json` usando el contenido de `raw_history.txt` y las correcciones manuales del script.

## Siguiente fase

La siguiente mejora natural es conectar la web a una base de datos para que el cuadro de pegado guarde directamente sin tocar `data.json`.
