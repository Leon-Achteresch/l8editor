export function createAccountFixture() {
  let profileCalls=0; let signOutCalls=0; let finish;
  return {
    props:{onProfile:()=>{profileCalls++;},onSignOut:async()=>{signOutCalls++;if(signOutCalls===1)throw new Error("private-session-detail");if(signOutCalls===2)await new Promise(resolve=>{finish=resolve;});}},
    profileCalls:()=>profileCalls,signOutCalls:()=>signOutCalls,finish:()=>finish?.(),
  };
}

export async function runAccountMenuQa({ fixture, button, click, until, nextUiCheck, record, engineCall }) {
  const assert=(condition,message)=>{if(!condition)throw new Error(message);};
  const viewer=document.querySelector('.canvas-stage'); const initial=await engineCall("l8.snapshot");
  const action=name=>[...document.querySelectorAll('[role="menuitem"]')].find(item=>item.textContent.trim()===name);
  const open=async()=>{button("Konto").focus();click(button("Konto"));await until(()=>action("Abmelden"));};
  await record("account profile action closes its menu and preserves local editing",async()=>{
    await open();click(action("Konto verwalten"));await until(()=>!document.querySelector('[role="menu"]'));
    assert(fixture.profileCalls()===1&&document.querySelector('.canvas-stage')===viewer,"Profile action replaced local editor");
  });
  await record("account failure remains visible without exposing session details",async()=>{
    await open();click(action("Abmelden"));await until(()=>document.querySelector('[role="menu"] [role="alert"]'));
    assert(fixture.signOutCalls()===1,"Sign-out callback count wrong");
    assert(!document.querySelector('[role="menu"]').textContent.includes("private-session-detail"),"Private session error exposed");
    assert(document.querySelector('.canvas-stage')===viewer,"Failed sign-out lost editor");
  });
  await record("pending account action blocks duplicates and profile navigation then recovers",async()=>{
    click(action("Abmelden"));await until(()=>document.querySelector('[role="menu"] [role="status"]'));
    assert(action("Abmelden").getAttribute("aria-disabled")==="true"&&action("Konto verwalten").getAttribute("aria-disabled")==="true","Pending menu remains enabled");
    action("Abmelden").click();action("Konto verwalten").click();await nextUiCheck();
    assert(fixture.signOutCalls()===2&&fixture.profileCalls()===1,"Pending action duplicated");
    fixture.finish();await until(()=>!document.querySelector('[role="menu"]'));
    assert(document.querySelector('.canvas-stage')===viewer&&(await engineCall("l8.snapshot")).comp.id===initial.comp.id,"Account actions replaced project");
  });
}
