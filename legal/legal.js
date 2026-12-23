// تبديل اللغة في صفحتي الخصوصية والشروط؛ يتذكّر اختيار الموقع إن وُجد.
(function(){
  var KEY='afal.lang2';
  function apply(l){
    document.documentElement.lang=l; document.documentElement.dir=(l==='en'?'ltr':'rtl');
    document.querySelectorAll('[data-l]').forEach(function(e){e.hidden=(e.getAttribute('data-l')!==l)});
    try{localStorage.setItem(KEY,l)}catch(e){}
  }
  var l='ar'; try{ l=localStorage.getItem(KEY)||'ar'; }catch(e){}
  var q=(location.search.match(/[?&]lang=(ar|en)/)||[])[1]; if(q) l=q;
  apply(l==='en'?'en':'ar');
  document.querySelectorAll('.lang').forEach(function(b){b.addEventListener('click',function(){apply(document.documentElement.lang==='ar'?'en':'ar')})});
})();
