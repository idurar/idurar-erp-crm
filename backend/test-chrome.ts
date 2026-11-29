const {execFileSync}=require('child_process');
const fs=require('fs');
const path=require('path');
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const html='/Users/macbook/repo/idurar-erp-crm/backend/src/public/download/invoice/invoice-6b0c56b7edddf3767b1058ef.html';
const out='/Users/macbook/repo/idurar-erp-crm/backend/src/public/download/invoice/test.pdf';
const ud=path.join(require('os').tmpdir(),'idurar-chrome-profile');
fs.mkdirSync(ud,{recursive:true});
try {
  execFileSync(chrome, ['--headless=new','--disable-gpu','--no-sandbox','--disable-setuid-sandbox',`--user-data-dir=${ud}`,'--no-pdf-header-footer',`--print-to-pdf=${out}`,`file://${html}`], {timeout:30000,stdio:'ignore'});
  console.log('done', fs.existsSync(out));
} catch(e) {
  console.log('err', e.message);
}

export {};
