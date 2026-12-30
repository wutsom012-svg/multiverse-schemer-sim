import './style.css';
import { MultiverseSchemerApp } from './ui/app';

const root = document.getElementById('app');
if (root) {
  new MultiverseSchemerApp(root);
}
