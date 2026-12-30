# The dev server always uses port 5183

There is no backend: circuits are saved in the browser, and the browser keeps them per address. If the dev server moved to another free port, all saved circuits would seem to be gone, so it fails to start instead (`strictPort`).
