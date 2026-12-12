const test=require('node:test');const assert=require('node:assert/strict');
const{isOfferActive}=require('../src/offers');const{retrieve,answer,isOrderStatus}=require('../src/brew-buddy');const{normalizePhone,flags,isLateShipped,ticketsFor,suggest,searchOrders}=require('../src/orders');
test('offer window includes start and excludes end',()=>{const o={startsAt:'2026-12-01T00:00:00+05:30',endsAt:'2026-12-11T00:00:00+05:30'};assert.equal(isOfferActive(o,'2026-11-30T18:29:59.999Z'),false);assert.equal(isOfferActive(o,'2026-11-30T18:30:00.000Z'),true);assert.equal(isOfferActive(o,'2026-12-10T18:30:00.000Z'),false)});
test('BM25 aliases retrieve the right entry for Hinglish',()=>{assert.equal(retrieve('cold brew kitne din chalega?')[0].id,'kb-001');assert.equal(retrieve('ghar pe cold brew kaise banate hain?')[0].id,'kb-002');assert.equal(retrieve('order kahan hai?')[0].id,'kb-004')});
test('health questions always include the safety entry kb-003',()=>{for(const q of ['coffee during pregnancy','I have a heart condition','my medication and coffee'])assert.ok(retrieve(q).some(e=>e.id==='kb-003'))});
test('order-status requests skip the model call and reply in Hinglish',async()=>{let called=0;const result=await answer('order kahan hai?',{call:async()=>{called++;throw Error('should not be called')}});assert.equal(called,0);assert.equal(result.route,'order-skip-llm');assert.match(result.answer,/support team/i);assert.equal(isOrderStatus('where is my order?'),true)});
test('RAG answers stay fact-grounded but use a friendly prompt instead of dumping KB text',async()=>{
  let seen=null;
  await answer('How do I make cold brew at home?',{call:async({messages})=>{seen=messages;return{answer:'Mix 1:8, steep 12–16 hours, then strain.',input_tokens:8,output_tokens:12};}});
  assert.match(seen[0].content,/everyday language/i);
  assert.doesNotMatch(seen[1].content,/kb-00/i);
  const previous=process.env.GROQ_API_KEY;
  delete process.env.GROQ_API_KEY;
  try{
    const local=await answer('How do I make cold brew at home?');
    assert.equal(local.route,'retrieval-local-no-key');
    assert.match(local.answer,/Happy to help/i);
    assert.match(local.answer,/12–16 hours|12-16 hours/i);
    assert.ok(local.source_topics.includes('brewing'));
  }finally{
    if(previous!==undefined) process.env.GROQ_API_KEY=previous;
  }
});
test('stale tracking and angry messages use focused support handoffs without retrieval calls',async()=>{let called=0;const call=async()=>{called++;throw Error('should not be called')};const stale=await answer('How do I track an order if the tracking page has not updated?',{call});assert.equal(stale.route,'stale-tracking-skip-llm');assert.match(stale.answer,/3 business days/i);assert.match(stale.answer,/support@dailybrew\.com/i);const angry=await answer('Your coffee is disgusting and I am furious!',{call});assert.equal(angry.route,'empathetic-support-handoff');assert.match(angry.answer,/sorry/i);assert.match(angry.answer,/order number/i);assert.match(angry.answer,/support@dailybrew\.com/i);const unknown=await answer('When was my most recent coffee bag roasted?',{call});assert.equal(unknown.route,'low-confidence');assert.match(unknown.answer,/support@dailybrew\.com/i);assert.equal(called,0)});
test('the evaluation has fifteen questions and a matching expectation for each',()=>{const fs=require('node:fs');const path=require('node:path');const root=path.join(__dirname,'..','eval');const questions=fs.readFileSync(path.join(root,'questions.txt'),'utf8').trim().split(/\r?\n/);const expected=fs.readFileSync(path.join(root,'expected.md'),'utf8').trim().split(/\r?\n/);assert.equal(questions.length,15);assert.equal(expected.length,questions.length)});
test('phone normalization accepts India prefix and punctuation',()=>{assert.equal(normalizePhone('+91 98765-00011'),'9876500011');assert.equal(normalizePhone('09876500011'),'9876500011')});
test('order ID and AWB lookup return the customer’s full newest-first history',()=>{for(const key of ['DB10231','DL883201']){const found=searchOrders(key);assert.ok(found.length>1);assert.equal(found[0].customer_phone,'9876500011');assert.ok(found[0].created_at>=found.at(-1).created_at)}});
test('late flag is computed relative to explicit demo today',()=>{const order={status:'shipped',created_at:'2026-12-01T12:00:00Z',customer_phone:'9876500011'};assert.equal(isLateShipped(order,{today:'2026-12-11'}),true);assert.equal(isLateShipped(order,{today:'2026-12-05'}),false);assert.ok(flags(order,{today:'2026-12-11',tickets:[]}).includes('Shipped over 7 days'))});
test('multiple open tickets are flagged for the customer',()=>{const order={status:'packed',created_at:'2026-12-10',customer_phone:'9876500011'};const tickets=[{status:'open',customer_phone:'+91 9876500011',created_at:'2026-12-10'},{status:'open',customer_phone:'9876500011',created_at:'2026-12-11'}];assert.deepEqual(flags(order,{tickets,today:'2026-12-11'}),['Multiple open tickets']);assert.equal(ticketsFor('9876500011',tickets).length,2)});
test('returned order refund ticket gets a specific editable reply',()=>{assert.match(suggest({order_id:'DB42',status:'returned'},{message:'Please refund me'}),/refund request/i)});
test('no-order ticket gets a confirmation request instead of an invented status',()=>{assert.match(suggest(null,{message:'Where is my order?'}),/confirm the order ID or phone/i)});
test('rate limiter blocks after maxRequests within the window and resets after expiry',()=>{const{createRateLimiter}=require('../src/rate-limit');let t=1000;const check=createRateLimiter({maxRequests:2,windowMs:5000,now:()=>t});assert.equal(check('1.2.3.4').allowed,true);assert.equal(check('1.2.3.4').allowed,true);const blocked=check('1.2.3.4');assert.equal(blocked.allowed,false);assert.equal(blocked.retryAfterSeconds,5);assert.equal(check('5.6.7.8').allowed,true);t+=5001;assert.equal(check('1.2.3.4').allowed,true);});
test('Brew Buddy handles conversational chat and website info warmly outside strict KB hits',async()=>{
  let seen=null;
  const chatRes=await answer('How are you doing friend?',{
    call:async({messages})=>{
      seen=messages;
      return{answer:'Doing great! Daily Brew crafts 12-hour slow cold-steeped coffee.',input_tokens:12,output_tokens:15};
    }
  });
  assert.equal(chatRes.route,'conversational-llm');
  assert.match(seen[0].content,/greet back|website overview/i);
  assert.match(seen[1].content,/BREW15/i);
  assert.match(chatRes.answer,/Daily Brew/i);

  let siteSeen=null;
  await answer('Tell me about your website!',{
    call:async({messages})=>{
      siteSeen=messages;
      return{answer:'Daily Brew is a slow-steeped cold brew storefront built by Jeet Patel.',input_tokens:15,output_tokens:16};
    }
  });
  assert.match(siteSeen[0].content,/greet customers naturally|website highlights/i);
  assert.match(siteSeen[1].content,/\/ai-logs/i);
});
test('held-out edge cases catch Hinglish complaints, reinforce Hinglish language lock, and forbid unverified claims',async()=>{
  let called=0;
  const angryHinglish=await answer('Tum log chor ho, paisa le liya aur kuch nahi bheja!!',{
    call:async()=>{called++;throw Error('should not call LLM on Hinglish angry complaint');}
  });
  assert.equal(called,0);
  assert.equal(angryHinglish.route,'empathetic-support-handoff');
  assert.match(angryHinglish.answer,/order number/i);
  assert.match(angryHinglish.answer,/support@dailybrew\.com/i);

  let seen=null;
  await answer('Ye pack khulne ke baad kitne din tak theek rahega?',{
    call:async({messages})=>{seen=messages;return{answer:'Ise fridge mein 2-6°C par rakhein aur 7 din mein finish karein.',input_tokens:10,output_tokens:12};}
  });
  assert.match(seen[1].content,/Romanized Hinglish/i);
  assert.match(seen[0].content,/cool spot/i);
  assert.match(seen[0].content,/pin code/i);
  assert.match(seen[0].content,/vegan/i);
  assert.match(seen[0].content,/taste/i);
});
