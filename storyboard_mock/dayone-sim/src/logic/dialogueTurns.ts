type TurnKind = 'ambient' | 'interaction' | 'player';

export interface DialogueTurn {
  controller: AbortController;
  kind: TurnKind;
  key: string;
}

export class DialogueTurns {
  private current: DialogueTurn | undefined;
  private lastDirectTurn = -Infinity;

  begin(kind: TurnKind, key: string, audioBusy = false, now = performance.now()): DialogueTurn | undefined {
    if (this.current?.key === key) return;
    if (kind === 'ambient' && (this.current || audioBusy || now - this.lastDirectTurn < 8_000)) return;
    if (kind === 'interaction' && this.current?.kind === 'player') return;

    this.cancel();
    if (kind !== 'ambient') this.lastDirectTurn = now;
    const turn = { controller: new AbortController(), kind, key };
    this.current = turn;
    return turn;
  }

  isCurrent(turn: DialogueTurn) {
    return this.current === turn;
  }

  finish(turn: DialogueTurn) {
    if (!this.isCurrent(turn)) return false;
    this.current = undefined;
    return true;
  }

  cancel() {
    const turn = this.current;
    this.current = undefined;
    turn?.controller.abort();
  }

  reset() {
    this.cancel();
    this.lastDirectTurn = -Infinity;
  }
}
