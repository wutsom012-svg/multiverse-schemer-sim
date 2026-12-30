import './style.css';
import { LivingNovelReader } from './ui/reader';

const root = document.getElementById('app');
if (root) {
  new LivingNovelReader(root);
}
