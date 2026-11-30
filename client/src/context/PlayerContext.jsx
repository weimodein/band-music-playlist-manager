// Playback state. next() and prev() follow the current node's nextId and prevId in the latest
// `nodes` the server sent, never an array index.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const PlayerContext = createContext(null);

export function PlayerProvider({ playlistId, nodes, children }) {
  const [currentNodeId, setCurrentNodeId] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const prevNodes = useRef(nodes);

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const current = currentNodeId === null ? null : byId.get(currentNodeId) ?? null;
  const prevNode = current && current.prevId !== null ? byId.get(current.prevId) ?? null : null;
  const nextNode = current && current.nextId !== null ? byId.get(current.nextId) ?? null : null;

  // a different playlist: stop
  useEffect(() => {
    setCurrentNodeId(null);
    setIsPlaying(false);
  }, [playlistId]);

  // The playing node left the list: continue with its old next node, or its old prev at the tail.
  useEffect(() => {
    const before = prevNodes.current;
    prevNodes.current = nodes;
    if (currentNodeId === null || byId.has(currentNodeId)) return;
    const gone = before.find((n) => n.id === currentNodeId);
    const heir = gone && (gone.nextId !== null ? gone.nextId : gone.prevId);
    if (heir !== null && heir !== undefined && byId.has(heir)) {
      setCurrentNodeId(heir);
    } else {
      setCurrentNodeId(null);
      setIsPlaying(false);
    }
  }, [nodes, byId, currentNodeId]);

  const play = useCallback(
    (nodeId) => {
      if (nodeId !== undefined) {
        setCurrentNodeId(nodeId);
      } else if (currentNodeId === null && nodes.length > 0) {
        setCurrentNodeId(nodes[0].id); // nothing chosen yet: start at the head
      }
      setIsPlaying(true);
    },
    [currentNodeId, nodes]
  );
  const pause = useCallback(() => setIsPlaying(false), []);
  const next = useCallback(() => {
    if (nextNode) setCurrentNodeId(nextNode.id); // at the tail there is nothing to follow
  }, [nextNode]);
  const prev = useCallback(() => {
    if (prevNode) setCurrentNodeId(prevNode.id);
  }, [prevNode]);
  // a song ended: follow next, or stop at the tail
  const ended = useCallback(() => {
    if (nextNode) setCurrentNodeId(nextNode.id);
    else setIsPlaying(false);
  }, [nextNode]);

  const value = useMemo(
    () => ({ currentNodeId, current, prevNode, nextNode, isPlaying, play, pause, next, prev, ended, setIsPlaying }),
    [currentNodeId, current, prevNode, nextNode, isPlaying, play, pause, next, prev, ended]
  );
  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside <PlayerProvider>');
  return ctx;
}
