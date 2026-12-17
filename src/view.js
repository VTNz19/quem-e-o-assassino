const ACTING_ROLES = ['wolf', 'seer', 'doctor'];

function needsAction(game, me) {
  if (!me.alive) return false;
  if (game.phase === 'night') {
    return ACTING_ROLES.includes(me.role) && game.nightActions[me.id] === undefined;
  }
  if (game.phase === 'day') return game.votes[me.id] === undefined;
  return false;
}

function publicPlayer(game, p) {
  const base = { id: p.id, name: p.name, alive: p.alive };
  return game.phase === 'ended' ? { ...base, role: p.role } : base;
}

export function viewFor(game, playerId) {
  const me = game.players.find((p) => p.id === playerId);
  if (!me) throw new Error('Jogador não encontrado.');
  const view = {
    phase: game.phase,
    round: game.round,
    you: { id: me.id, name: me.name, role: me.role, alive: me.alive, isHost: me.id === game.hostId },
    players: game.players.map((p) => publicPlayer(game, p)),
    options: game.options,
    needsAction: needsAction(game, me),
    lastNight: game.lastNight ?? undefined,
    lastVote: game.lastVote ?? undefined,
    winner: game.winner ?? undefined,
  };
  if (me.role === 'wolf') {
    view.wolfMates = game.players.filter((p) => p.role === 'wolf' && p.id !== me.id).map((p) => p.id);
  }
  if (me.role === 'wolf' && game.phase === 'night') {
    const picks = Object.fromEntries(game.players
      .filter((p) => p.role === 'wolf' && p.id !== me.id && game.nightActions[p.id] !== undefined)
      .map((p) => [p.id, game.nightActions[p.id]]));
    if (Object.keys(picks).length) view.wolfVotes = picks;
  }
  if (me.role === 'seer' && game.seerResult) view.seerResult = game.seerResult;
  if (me.role === 'doctor' && game.phase === 'night') {
    view.blockedTargetId = game.lastProtectedId;
  }
  return view;
}
