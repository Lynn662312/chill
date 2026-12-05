import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({base:'./',publicDir:fileURLToPath(new URL('../public',import.meta.url)),server:{port:5175,strictPort:true},preview:{port:4175,strictPort:true}});
