// Android's back button, and Escape on a keyboard, close what is open instead of leaving the app.
// The browser hands over the press only while a watcher exists, so there is one exactly while something is open.
export function createBack({ isOpen, step, Watcher }) {
  let watcher = null;
  function sync() {
    if (!isOpen()) {
      watcher?.destroy();
      watcher = null;
    } else if (!watcher && Watcher) {
      watcher = new Watcher();
      watcher.onclose = () => {
        // Each watcher serves one press.
        watcher = null;
        step();
        sync();
      };
    }
  }
  return { sync };
}
