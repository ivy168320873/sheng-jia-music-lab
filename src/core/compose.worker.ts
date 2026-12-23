import { composeWav } from './localComposer';
import type { LocalRecipe } from './localComposer';
const endpoint=self as unknown as { onmessage: ((event: MessageEvent<LocalRecipe>)=>void)|null; postMessage: (message: unknown, transfer?: Transferable[])=>void };
endpoint.onmessage=(event)=>{
  try {
    const audio=composeWav(event.data, progress=>endpoint.postMessage({progress}));
    endpoint.postMessage({audio},[audio]);
  } catch (error) {
    endpoint.postMessage({error:error instanceof Error?error.message:String(error)});
  }
};
