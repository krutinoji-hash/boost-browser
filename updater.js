// Автообновление через GitHub Releases (electron-updater).
// Работает только в установленной (собранной) версии, при `npm start` ничего не делает.
const { app, dialog } = require('electron')

function setupUpdater(getWindow) {
  if (!app.isPackaged) return
  let autoUpdater
  try { ({ autoUpdater } = require('electron-updater')) } catch (e) { return }

  autoUpdater.autoDownload = true            // скачивать обновление в фоне
  autoUpdater.autoInstallOnAppQuit = true    // поставить при закрытии браузера
  autoUpdater.allowPrerelease = false        // только обычные релизы, не черновики

  let asked = false
  autoUpdater.on('update-downloaded', (info) => {
    if (asked) return
    asked = true
    const w = getWindow()
    const opts = {
      type: 'info',
      buttons: ['Перезапустить сейчас', 'Позже'],
      defaultId: 0, cancelId: 1,
      title: 'Обновление Boost Browser',
      message: 'Доступна новая версия ' + info.version,
      detail: 'Она уже скачана. Перезапустить браузер, чтобы обновиться? Если выбрать «Позже», обновление поставится при закрытии.'
    }
    const p = (w && !w.isDestroyed()) ? dialog.showMessageBox(w, opts) : dialog.showMessageBox(opts)
    p.then((r) => { if (r.response === 0) autoUpdater.quitAndInstall() }).catch(() => {})
  })
  autoUpdater.on('error', () => {})          // нет интернета и т.п. — молча пробуем позже

  const check = () => { try { autoUpdater.checkForUpdates().catch(() => {}) } catch (e) {} }
  setTimeout(check, 10 * 1000)               // через 10 секунд после запуска
  setInterval(check, 4 * 60 * 60 * 1000)     // и каждые 4 часа
}

module.exports = { setupUpdater }
