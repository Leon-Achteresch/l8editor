import { createRoot } from 'react-dom/client';
import { MediaRelink } from './MediaRelink';
import { ExportCheck } from './ExportCheck';
import { TextVariants } from './TextVariants';
const root=document.getElementById('root');
if(root)createRoot(root).render(document.documentElement.dataset.concept==='media'?<MediaRelink/>:document.documentElement.dataset.concept==='export'?<ExportCheck/>:<TextVariants/>);
