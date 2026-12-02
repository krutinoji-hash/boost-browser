# Boost Browser

## Запуск для разработки
    npm install
    npm start

## Сборка установщика (локально)
    npm run dist        # файл появится в папке dist/

## Выпуск обновления для всех пользователей
1. В package.json поменяй `owner` и `repo` в разделе build.publish на свои.
2. Подними `version` в package.json (например 1.0.0 → 1.0.1), закоммить и запушь.
3. Создай и отправь тег:
       git tag v1.0.1
       git push origin v1.0.1
4. GitHub Actions соберёт установщик и создаст Release. Браузеры пользователей
   проверяют обновления через 10 секунд после запуска и каждые 4 часа,
   скачивают в фоне и предлагают перезапуститься.

Версия в теге и в package.json должна совпадать. Репозиторий должен быть публичным
(для приватного нужен токен внутри приложения — так делать не надо).

## Безопасность — раз в 1–2 месяца
Ядро (Chromium) приходит вместе с Electron. Chromium постоянно латает дыры,
поэтому регулярно: `npm install electron@latest`, проверь что всё работает,
выпусти новую версию по схеме выше.

## Обязательные файлы в корне
main.js, renderer.js, skin.js, updater.js, webview-preload.js, index.html,
icon.ico, icon.png, package.json, build/installer.nsh
