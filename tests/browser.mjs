// Runs only against the disposable demo created by scripts/demo.mjs.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {local} from '../scripts/local-env.mjs';
import {createClient} from '@supabase/supabase-js';
import {setTimeout as delay} from 'node:timers/promises';
import {mkdirSync} from 'node:fs';
const {sql,url,key}=local();
const ui='http://127.0.0.1:5184', inbox='http://127.0.0.1:57424/api/v1';
assert.equal(sql("select count(*) from auth.users where email like '%@example.test'"),'3','Start a fresh local demo');
const errors=[];
mkdirSync('.local',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
const pages=[];
async function pageFor(width){
    const page=await browser.newPage({viewport:{width,height:900}});
    pages.push(page);
    page.setDefaultTimeout(9000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
        if(![ui,url].includes(new URL(route.request().url()).origin)){errors.push('Unexpected destination');return route.abort();}
        return route.continue();
    });
    await page.goto(ui);
    await page.getByRole('heading',{name:'Войти в календарь'}).waitFor();
    return page;
}
async function mail(email,after){
    for(let i=0;i<35;i++){
        const {messages}=await (await fetch(inbox+'/messages')).json();
        const m=messages.find(m=>m.To.some(x=>x.Address===email)&&!after.has(m.ID));
        if(m){
            const body=await (await fetch(inbox+'/message/'+m.ID)).json();
            const token=(body.Text+' '+body.HTML).match(/\b\d{8}\b/);
            if(!token)throw Error('Template did not contain an eight-digit OTP');
            return token[0];
        }
        await delay(250);
    }
    throw Error('No local verification email for '+email.split('@')[0]);
}
async function login(page,name){
    const email=name+'@example.test';
    const after=new Set((await (await fetch(inbox+'/messages')).json()).messages.map(m=>m.ID));
    await page.getByLabel('Электронная почта').fill(email);
    await page.getByRole('button',{name:'Получить код'}).click();
    await page.getByLabel('Код из письма').fill(await mail(email,after));
    await page.getByRole('button',{name:'Подтвердить',exact:true}).click();
}
try{
    const outsider=createClient(url,key,{auth:{persistSession:false}});
    const {error}=await outsider.auth.signUp({email:'outsider@example.test',password:crypto.randomUUID()});
    assert.ok(error,'Public signup should be closed');
    const admin=await pageFor(1220);
    await admin.screenshot({path:'.local/login.png'});
    const member=await pageFor(390);
    await member.screenshot({path:'.local/mobile.png'});
    await login(admin,'admin');
    await admin.getByRole('button',{name:'Доступ',exact:true}).waitFor();
    await login(member,'member');
    const waiting=member.getByText('Заявка на проверке');
    await waiting.or(member.getByRole('button',{name:'Мой календарь'})).first().waitFor();
    if(await waiting.isVisible()){
    await waiting.waitFor();
    assert.equal(await member.getByRole('navigation').count(),0);
    await admin.getByRole('button',{name:'Доступ',exact:true}).click();
    await admin.getByText('member@example.test',{exact:false}).first().waitFor();
    admin.on('dialog',dialog=>dialog.accept());
    await admin.getByRole('button',{name:'Подтвердить',exact:true}).first().click();
    await admin.getByText('Нет новых заявок').waitFor();
    await member.getByRole('button',{name:'Проверить статус'}).click();
    }
    await member.getByRole('button',{name:'Мой календарь'}).waitFor();
    assert.equal(await member.getByRole('button',{name:'Команда',exact:true}).count(),0);
    const planned=Number(sql("select count(*) from schedules where status='pending'"));
    assert.ok(planned<=1);
    if(!planned){
    await member.getByRole('button',{name:/^1 число, не заполнено/}).click();
    await member.getByRole('button',{name:'Отправить',exact:true}).click();
    await member.getByRole('button',{name:'1 число',exact:true}).waitFor();
    }
    await member.screenshot({path:'.local/member.png'});
    await admin.getByRole('button',{name:'Команда',exact:true}).click();
    await admin.getByText('Участник команды',{exact:true}).first().waitFor();
    await admin.screenshot({path:'.local/team.png'});
    await admin.getByRole('button',{name:/Заявки/}).first().click();
    await admin.getByText('Участник команды',{exact:true}).first().waitFor();
    assert.equal(sql("select count(*) from public.schedules where status='pending'"),'1');
    await admin.getByText('Участник команды',{exact:true}).first().click();
    await admin.getByTitle('Одобрить',{exact:true}).last().click();
    await admin.waitForTimeout(550);
    assert.equal(sql("select count(*) from public.schedules where status='approved'"),'1');
    await member.reload();
    await member.getByRole('button',{name:'1 число',exact:true}).waitFor();
    assert.ok(await member.evaluate(()=>document.body.scrollWidth<=window.innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS closed signup, real OTP, manual review, mobile submission, admin approval and isolated traffic');
} catch(error){
    for(const [i,p] of pages.entries()){
        // Do not capture login forms containing OTPs.
        if(!await p.locator('input[autocomplete=one-time-code]').count())await p.screenshot({path:'.local/failed'+i+'.png'});
    }
    console.error(errors, error.message.split('\n').slice(0,3).join(' '));process.exitCode=1;
} finally {await browser.close();}
