/// <reference lib="webworker" />
import { runSandbox } from '../endgame/sandbox';

onmessage = (event: MessageEvent<{ text: string; scripts: string[] }>) => {
  try {
    const { text, scripts } = event.data;
    postMessage({ result: runSandbox(text, scripts) });
  } catch (error) {
    postMessage({ error: error instanceof Error ? error.message.slice(0, 400) : 'Cenário recusado.' });
  }
};
