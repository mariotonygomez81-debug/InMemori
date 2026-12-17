[object Object]

### Pruebas de integración interna del supervisor
La suite de `workers/tests/test_worker_supervisor.py` cubre además la coordinación real de clases `Supervisor` y `WorkerState`, manteniendo procesos externos simulados:
- Arranque conjunto de render y YouTube por el bucle del supervisor.
- Caída del proceso render y recuperación de un PID simulado nuevo, conservando el PID/instancia de YouTube.
- Snapshot agregado: todos saludables y degradación global cuando un worker cae.
- Carrera watchdog/SIGTERM: el bloqueo serializa el ciclo de recuperación con el apagado; no se crean procesos adicionales después de la parada.
- Apagado completo: ambos grupos reciben SIGTERM, los procesos simulados terminan y las referencias se liberan (sin procesos huérfanos en el modelo de prueba).

**Aislamiento:** Popen y killpg están sustituidos por dobles de prueba; no se ejecutan los módulos de workers, no se lanzan procesos del sistema ni se conecta ningún servicio externo.

**CI:** [GitHub Actions #49955897853](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/49955897853), commit `e1dd2ce713349f0e724f3a281e118ccddf68a7b4`, Python 3.11.18, 15 tests PASS (`Ran 15 tests in 1.095s — OK`). Una primera ejecución de integración detectó que el doble de procesos no reflejaba el efecto de SIGTERM sobre el estado del proceso; se corrigió el mock del grupo de procesos y la ejecución posterior pasó.
