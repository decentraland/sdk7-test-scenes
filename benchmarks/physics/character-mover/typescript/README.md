# Lean TypeScript Character Mover

Контроллер перемещает вертикальную капсулу в мире статических боксов, включая поворот вокруг Y. Пространственный индекс отсеивает дальние боксы. Sweep ограничивает шаг до контакта, а решение контактных плоскостей позволяет скользить и устранять начальное пересечение. Ядро состоит из `index.ts`, `geometry.ts` и `spatial-index.ts` и работает в SDK7 на TypeScript без зависимостей.

## Подключение

Скопируйте три файла ядра рядом со своим SDK7-кодом. Создайте mover один раз для данной геометрии. Передавайте положение ног и смещение за тик в метрах. Применяйте возвращённую позицию к `Transform`.

```ts
import { createCharacterMover, type Vec3 } from './mover/index.js'

const mover = createCharacterMover({ radius: 0.3, height: 1.6 }, [
  { min: [0, -1, 0], max: [16, 0, 16] },
  { min: [6, 0, 4], max: [6.2, 2, 10], yaw: Math.PI / 8 }
])

let feet: Vec3 = [4, 0, 6]

export function stepNpc(displacement: Vec3) {
  const movement = mover.move(feet, displacement)
  feet = movement.position
  return movement
}
```

`firstFraction` описывает первый sweep, `casts` — количество итераций шага. `maxResidualOverlap` показывает глубину оставшегося пересечения в метрах. Если геометрия физически зажимает капсулу, драйвер может использовать эту диагностику, чтобы отклонить позу. Драйвер задаёт желаемое смещение, опору, прыжок и выбор маршрута.

Коррекция пересечения работает по локальным плоскостям контакта. При глубоком старте на стыке боксов результат может зависеть от разбиения стены и порядка коллайдеров. В контрольном случае капсула радиусом 0,3 м внутри метровой стены вышла на 5 мм остаточного проникновения для цельного бокса. После разбиения стены пополам вдоль её длины та же команда сохранила 595 мм пересечения. `maxResidualOverlap` явно отражает этот случай.

## Сверка с C

Команды выполняются из общей рабочей папки с checkout Physics и Navigation Lab. Проверка сравнивает каждый шаг с [записью C-эталона](../results.windows-x64.json), сверяет исходные окна позиций и ограничивает остаточное проникновение 6 мм. Допуск позиции и длины первого sweep составляет 8 мм и учитывает контактный допуск C на двух осях. Отдельные проверки покрывают глубокое пересечение, повторное скольжение, падение, одновременные контакты, вертикальное скольжение в клине и отсечение 1024 дальних боксов.

На 13 командах из 10 исходных сценариев максимальная разница с C составила 7,635 мм по позиции и 7,071 мм по длине первого sweep. Восемь отдельных проверок прошли. Два запуска сравнения совпали побайтово.

```powershell
$lab = (Resolve-Path 'sdk7-test-scenes-navigation/scenes/95,-11-ground-navigation').Path
$port = (Resolve-Path 'sdk7-test-scenes-physics/benchmarks/physics/character-mover/typescript').Path
$preview = Join-Path (Get-Location).Path '.box3d-lean-preview'
Push-Location $lab
try {
  pnpm exec tsx "$port/validate.mts"
  pnpm exec node "$port/prepare-sdk-preview.mjs" $lab $preview
  pnpm exec sdk-commands build --skip-install --dir $preview
  pnpm exec sdk-commands start --skip-build --no-watch --no-client --dir $preview --port 18771
} finally { Pop-Location }
```

Подключите Explorer к локальному превью на `127.0.0.1:18771`, участок `95,-11`. Проба выполняет запросы движения по одному, рисует боксы и применяет результат к SDK `Transform`. Маркер `[box3d-lean-ts]` содержит 10 результатов и итоговую строку `done` с числом команд.
