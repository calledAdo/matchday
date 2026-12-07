import {expect,it} from 'vitest';
import {activeNav} from './nav';
it.each([
 ['/','Home'],['/following','Following'],['/portfolio','Me'],['/me','Me'],
 ['/curators','Discover curators'],['/c/other','Discover curators'],['/c/owner','My curator page']
])('selects one desktop destination for %s',(path,label)=>expect(activeNav(path,'owner',null,false)).toBe(label));
it('selects Create on either phone creation route',()=>{
 expect(activeNav('/c/owner','owner','create',true)).toBe('Create');
 expect(activeNav('/curators/new',undefined,null,true)).toBe('Create');
});

it.each([false,true])('leaves market details unselected (phone=%s)', phone=>{
 expect(activeNav('/m/market',undefined,null,phone)).toBeNull();
});
it('phone: another curator page lights no tab, your own lights Create',()=>{
 expect(activeNav('/c/budget-baller','topbhoy',null,true)).toBeNull();
 expect(activeNav('/c/topbhoy','topbhoy',null,true)).toBe('Create');
 expect(activeNav('/c/budget-baller','topbhoy',null,false)).toBe('Discover curators');
});
