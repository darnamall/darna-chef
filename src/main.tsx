import {createRoot} from 'react-dom/client';
import './index.css';

const mount = document.getElementById('root');
if (!mount) {
  throw new Error('DARNA CHEF: root element #root was not found.');
}

const root = createRoot(mount);

function showStartupError(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  root.render(
    <div style={{minHeight:'100vh',display:'grid',placeItems:'center',padding:24,background:'#FAF7F0',color:'#13221C',fontFamily:'Arial,sans-serif',direction:'rtl'}}>
      <div style={{maxWidth:440,width:'100%',padding:24,borderRadius:20,background:'#fff',border:'1px solid #E5DECB',textAlign:'center'}}>
        <h1 style={{color:'#0A3D2E'}}>DARNA CHEF</h1>
        <p>صار خلل وقت تشغيل التطبيق. / Une erreur est survenue au démarrage.</p>
        <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere',textAlign:'left',direction:'ltr',fontSize:12,background:'#F4F1E9',padding:12,borderRadius:10}}>{message}</pre>
        <button onClick={() => window.location.reload()} style={{padding:'12px 20px',border:0,borderRadius:10,background:'#0A3D2E',color:'#fff'}}>إعادة المحاولة / Réessayer</button>
      </div>
    </div>
  );
}

window.addEventListener('error', (event) => {
  console.error('[DARNA CHEF startup]', event.error || event.message);
});
window.addEventListener('unhandledrejection', (event) => {
  console.error('[DARNA CHEF promise]', event.reason);
});

root.render(
  <div style={{minHeight:'100vh',display:'grid',placeItems:'center',background:'#0A3D2E',color:'#DFB968',fontFamily:'Arial,sans-serif'}}>
    DARNA CHEF…
  </div>
);

import('./App.tsx')
  .then(({default: App}) => root.render(<App />))
  .catch(showStartupError);
