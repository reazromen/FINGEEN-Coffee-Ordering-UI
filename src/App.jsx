import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Check, CheckCircle2, Clock3, Coffee, CupSoda,
  Flame, Heart, Home, MapPin, Minus, PackageCheck, Plus, Search, ShoppingBag,
  Sparkles, Star, UserRound, X, CreditCard, ChevronRight, LoaderCircle, ShieldCheck,
} from 'lucide-react';

const BASE = import.meta.env.BASE_URL;
const money = (value) => new Intl.NumberFormat('en-BD', { style:'currency', currency:'BDT', maximumFractionDigits:0 }).format(value);
const products = [
  { id:'classic-ice', name:'Classic Iced Coffee', note:'Smooth, bold and refreshingly simple.', price:150, category:'Iced', badge:'Bestseller', rating:'4.9', image:'iced-coffee.jpg', tags:['Cold','Popular'] },
  { id:'choco-ice', name:'Iced Chocolate Coffee', note:'Creamy coffee with a rich chocolate finish.', price:190, category:'Chocolate', badge:'New favourite', rating:'4.8', image:'cold-brew.jpg', tags:['Cold','Chocolate'] },
  { id:'vanilla-latte', name:'Vanilla Cream Latte', note:'A soft vanilla aroma with a silky coffee base.', price:180, category:'Latte', badge:'House pick', rating:'4.9', image:'iced-latte.jpg', tags:['Cold','Creamy'] },
  { id:'black-hot', name:'Classic Hot Coffee', note:'A warm, balanced cup for a slower moment.', price:120, category:'Hot', badge:'Everyday', rating:'4.7', image:'coffee-pour.jpg', tags:['Hot','Classic'] },
  { id:'mocha', name:'Mocha Cloud', note:'Chocolate notes, mellow coffee and a creamy top.', price:200, category:'Chocolate', badge:'Popular', rating:'4.9', image:'black-coffee.jpg', tags:['Hot','Chocolate'] },
  { id:'cold-brew', name:'Bold Cold Brew', note:'Deep coffee character, served chilled over ice.', price:170, category:'Iced', badge:'Less sweet', rating:'4.8', image:'cold-brew.jpg', tags:['Cold','Bold'] },
];
const categories = [
  { name:'All drinks', count:6, icon:Coffee },
  { name:'Iced', count:3, icon:CupSoda },
  { name:'Hot', count:1, icon:Flame },
  { name:'Chocolate', count:2, icon:Sparkles },
  { name:'Latte', count:1, icon:Coffee },
];
const readStorage = (key, fallback) => { try { const value=localStorage.getItem(key); return value?JSON.parse(value):fallback; } catch { return fallback; } };

function App() {
  const [category,setCategory] = useState('All drinks');
  const [query,setQuery] = useState('');
  const [cart,setCart] = useState(() => readStorage('fingeen-cart-v1',[]));
  const [orders,setOrders] = useState(() => readStorage('fingeen-orders-v1',[]));
  const [selected,setSelected] = useState(null);
  const [size,setSize] = useState('Large');
  const [sugar,setSugar] = useState('Regular');
  const [creamer,setCreamer] = useState(true);
  const [drawer,setDrawer] = useState('');
  const [toast,setToast] = useState('');
  const [saved,setSaved] = useState([]);
  const [activeOrder,setActiveOrder] = useState(null);
  const [paymentMethod,setPaymentMethod] = useState('bkash');
  const [paymentBusy,setPaymentBusy] = useState(false);
  const [paymentError,setPaymentError] = useState('');
  useEffect(() => { localStorage.setItem('fingeen-cart-v1',JSON.stringify(cart)); },[cart]);
  useEffect(() => { localStorage.setItem('fingeen-orders-v1',JSON.stringify(orders)); },[orders]);
  useEffect(() => {
    const orderId = new URLSearchParams(window.location.search).get('order');
    if (!orderId) return;
    setDrawer('tracking');
    fetch('/vending-api/orders/' + encodeURIComponent(orderId))
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || 'Could not retrieve payment status.');
        setActiveOrder({ ...data, id: data.orderId || orderId, total: Number(data.total || data.amount || 0), mode: 'bkash', state: data.status || 'pending' });
      })
      .catch((error) => setPaymentError(error.message));
  }, []);
  const visibleProducts = useMemo(() => products.filter((item) => {
    const inCategory = category==='All drinks' || item.category===category || item.tags.includes(category);
    return inCategory && (item.name+' '+item.note+' '+item.category).toLowerCase().includes(query.trim().toLowerCase());
  }),[category,query]);
  const cartCount = cart.reduce((sum,item)=>sum+item.qty,0);
  const subtotal = cart.reduce((sum,item)=>sum+item.price*item.qty,0);
  const selectedPrice = selected ? selected.price+(size==='Large'?30:0) : 0;
  function notify(message) { setToast(message); window.clearTimeout(notify.timeout); notify.timeout=window.setTimeout(()=>setToast(''),2400); }
  function openProduct(product) { setSelected(product); setSize('Large'); setSugar('Regular'); setCreamer(true); }
  function addToCart(product,chosenSize='Large',chosenSugar='Regular',withCreamer=true) {
    const price=product.price+(chosenSize==='Large'?30:0);
    const key=[product.id,chosenSize,chosenSugar,withCreamer?'creamer':'no-creamer'].join(':');
    setCart((current)=>{ const found=current.find((item)=>item.key===key); return found?current.map((item)=>item.key===key?{...item,qty:item.qty+1}:item):[...current,{key,id:product.id,name:product.name,image:product.image,size:chosenSize,sugar:chosenSugar,creamer:withCreamer,price,qty:1}]; });
    setSelected(null); notify('Added to your bag');
  }
  function setQuantity(key,delta) { setCart((current)=>current.map((item)=>item.key===key?{...item,qty:item.qty+delta}:item).filter((item)=>item.qty>0)); }
  function placePreviewOrder() {
    if(!cart.length)return;
    const order={id:'FG-'+String(Date.now()).slice(-6),items:cart,total:subtotal,createdAt:new Date().toISOString(),state:'confirmed',mode:'preview'};
    setOrders((current)=>[order,...current]); setActiveOrder(order); setCart([]); setDrawer('tracking'); notify('Preview order created');
  }
  async function payWithBkash() {
    if (!cart.length || paymentBusy) return;
    setPaymentBusy(true);
    setPaymentError('');
    try {
      const response = await fetch('/vending-api/payments/bkash/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cart.map(({ id, qty, size, sugar, creamer }) => ({ id, qty, size, sugar, creamer })) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || 'bKash checkout could not be started.');
      const checkoutUrl = new URL(data.checkoutUrl || data.bKashURL);
      if (checkoutUrl.protocol !== 'https:' || !checkoutUrl.hostname.toLowerCase().endsWith('bkash.com')) {
        throw new Error('The payment service returned an invalid checkout address.');
      }
      window.location.assign(checkoutUrl.href);
    } catch (error) {
      setPaymentError(error.message === 'Failed to fetch'
        ? 'bKash service is not connected yet. The merchant payment service must be configured first.'
        : error.message);
      setPaymentBusy(false);
    }
  }
  function toggleSaved(id) { setSaved((current)=>current.includes(id)?current.filter((x)=>x!==id):[...current,id]); }
  const tracking=activeOrder||orders[0]||null;

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#home" aria-label="FINGEEN Coffee home"><span className="brand-mark"><Coffee size={19} strokeWidth={2.5}/></span><span className="brand-copy"><b>FINGEEN</b><small>COFFEE STUDIO</small></span></a>
      <nav className="desktop-nav" aria-label="Main navigation"><a className="nav-link active" href="#menu">Menu</a><button className="nav-link" onClick={()=>setDrawer('tracking')}>Track order</button><a className="nav-link" href="#about">Our coffee</a></nav>
      <div className="top-actions"><button className="icon-button profile-button" aria-label="Your profile" onClick={()=>setDrawer('profile')}><UserRound size={19}/></button><button className="bag-button" onClick={()=>setDrawer('cart')} aria-label={`Open bag, ${cartCount} items`}><ShoppingBag size={17}/><span>My bag</span>{cartCount>0&&<i>{cartCount}</i>}</button></div>
    </header>

    <main id="home" className="page">
      <section className="welcome-row"><div><p className="eyebrow">GOOD COFFEE, GOOD DAY</p><h1>A little joy in <em>every cup.</em></h1><p className="welcome-copy">Freshly made favourites, ready when you are.</p></div><div className="pickup-pill"><span className="pickup-dot"/><span><b>FINGEEN Lab</b><small>Pickup · Khulna</small></span><MapPin size={17}/></div></section>
      <section className="hero-card" aria-label="Featured drink">
        <div className="hero-copy"><span className="hero-kicker"><Sparkles size={13}/> THE WEEKEND PICK</span><h2>Make room for<br/><span>something cool.</span></h2><p>Meet our creamy iced coffee — smooth, chilled and made for your kind of break.</p><button className="hero-cta" onClick={()=>openProduct(products[0])}>Explore the pick <ArrowUpRight size={16}/></button></div>
        <div className="hero-image-wrap"><span className="hero-stamp"><Star size={12} fill="currentColor"/> 4.9 <small>customer love</small></span><img src={BASE+'images/iced-coffee.jpg'} alt="A glass of creamy iced coffee" className="hero-image"/></div><div className="hero-orbit orbit-one"/><div className="hero-orbit orbit-two"/>
      </section>

      <section className="category-section" id="menu">
        <div className="section-heading"><div><p className="eyebrow">FIND YOUR FAVOURITE</p><h2>What are you craving?</h2></div><span className="section-note">Made to order <span className="green-dot"/></span></div>
        <div className="category-list" role="tablist" aria-label="Drink categories">{categories.map((item)=>{const Icon=item.icon;return <button key={item.name} role="tab" aria-selected={category===item.name} className={`category-chip ${category===item.name?'selected':''}`} onClick={()=>setCategory(item.name)}><span className="category-icon"><Icon size={17}/></span><span>{item.name}</span><small>{item.count}</small></button>;})}</div>
      </section>

      <section className="menu-section">
        <div className="menu-heading"><div><p className="eyebrow">A GOOD PLACE TO START</p><h2>Popular right now <span className="sparkle">✳</span></h2></div><label className="search-box"><Search size={17}/><input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Search your drink" aria-label="Search drinks"/>{query&&<button aria-label="Clear search" onClick={()=>setQuery('')}><X size={15}/></button>}</label></div>
        <div className="product-grid">{visibleProducts.map((product)=><article className="product-card" key={product.id}>
          <button className="product-image-button" onClick={()=>openProduct(product)} aria-label={`View ${product.name}`}><img src={BASE+'images/'+product.image} alt={product.name} loading="lazy"/><span className="product-badge">{product.badge}</span></button>
          <button className={`save-button ${saved.includes(product.id)?'saved':''}`} aria-label={saved.includes(product.id)?'Remove from saved':'Save drink'} onClick={()=>toggleSaved(product.id)}><Heart size={16} fill={saved.includes(product.id)?'currentColor':'none'}/></button>
          <div className="product-info"><div className="product-title-row"><button onClick={()=>openProduct(product)}>{product.name}</button><span className="rating"><Star size={12} fill="currentColor"/>{product.rating}</span></div><p>{product.note}</p><div className="product-bottom"><b>{money(product.price)}<small> / regular</small></b><button className="add-button" onClick={()=>addToCart(product,'Regular')} aria-label={`Add ${product.name} to bag`}><Plus size={17}/></button></div></div>
        </article>)}{visibleProducts.length===0&&<div className="no-results"><Coffee size={28}/><b>No drinks found</b><span>Try another search or category.</span><button onClick={()=>{setQuery('');setCategory('All drinks');}}>Clear filters</button></div>}</div>
        <div className="menu-footnote"><span>☕</span> Every cup is prepared fresh, just for you.</div>
      </section>

      <section className="promise-strip" id="about"><div className="promise-icon"><PackageCheck size={20}/></div><div><b>Simple ingredients. Thoughtful coffee.</b><span>Small moments, made a little better.</span></div><ArrowRight size={18} className="promise-arrow"/></section>
    </main>
    <footer className="footer"><span>© 2026 FINGEEN Coffee Studio</span><span>MAKE IDEAS TANGIBLE <i>·</i> KHULNA, BANGLADESH</span></footer>
    <nav className="mobile-nav" aria-label="Mobile navigation"><a className="mobile-nav-active" href="#home"><Home size={19}/><small>Home</small></a><a href="#menu"><Coffee size={19}/><small>Menu</small></a><button onClick={()=>setDrawer('tracking')}><PackageCheck size={19}/><small>Orders</small></button><button onClick={()=>setDrawer('cart')} className="mobile-bag"><ShoppingBag size={19}/><small>Bag{cartCount?` · ${cartCount}`:''}</small></button></nav>

    {selected&&<div className="modal-backdrop" onMouseDown={(e)=>e.target===e.currentTarget&&setSelected(null)}><section className="detail-modal" role="dialog" aria-modal="true" aria-labelledby="detail-title"><button className="close-button" onClick={()=>setSelected(null)} aria-label="Close details"><X size={20}/></button><div className="detail-photo"><img src={BASE+'images/'+selected.image} alt={selected.name}/><span className="detail-badge"><Star size={12} fill="currentColor"/> {selected.rating}</span></div><div className="detail-content"><p className="eyebrow">MADE FRESH FOR YOU</p><h2 id="detail-title">{selected.name}</h2><p className="detail-desc">{selected.note}</p>
      <div className="option-block"><div className="option-label"><b>Choose your size</b><small>Pick your perfect cup</small></div><div className="option-buttons">{['Regular','Large'].map((item)=><button key={item} className={size===item?'option-active':''} onClick={()=>setSize(item)}>{item}<small>{item==='Large'?'+ ৳30':'Standard'}</small></button>)}</div></div>
      <div className="option-block"><div className="option-label"><b>Sugar level</b><small>Just the way you like it</small></div><div className="sugar-options">{['No sugar','Less','Regular','Extra'].map((item)=><button key={item} className={sugar===item?'sugar-active':''} onClick={()=>setSugar(item)}>{item}</button>)}</div></div>
      <label className="check-option"><input type="checkbox" checked={creamer} onChange={(e)=>setCreamer(e.target.checked)}/><span>Make it creamy</span><small>+ comfort, no extra charge</small></label>
      <div className="detail-buy"><div><small>YOUR CUP</small><b>{money(selectedPrice)}</b></div><button className="primary-button" onClick={()=>addToCart(selected,size,sugar,creamer)}>Add to bag <Plus size={17}/></button></div>
    </div></section></div>}

    {drawer&&<div className="drawer-backdrop" onMouseDown={(e)=>e.target===e.currentTarget&&setDrawer('')}><aside className="drawer-panel" role="dialog" aria-modal="true" aria-label={drawer==='cart'?'Your bag':drawer==='tracking'?'Order tracking':'Profile'}>
      <div className="drawer-header"><div><p className="eyebrow">{drawer==='cart'?'YOUR SELECTION':drawer==='tracking'?'YOUR COFFEE JOURNEY':'WELCOME TO FINGEEN'}</p><h2>{drawer==='cart'?'Your bag':drawer==='tracking'?'Track your order':'Coffee, your way'}</h2></div><button className="close-button static" onClick={()=>setDrawer('')} aria-label="Close panel"><X size={20}/></button></div>
      {drawer==='cart'&&<div className="drawer-body">{cart.length===0?<div className="empty-state"><span className="empty-cup"><Coffee size={30}/></span><h3>Your bag is taking a break.</h3><p>Add something delicious from the menu and it will show up here.</p><button className="primary-button" onClick={()=>setDrawer('')}>Explore menu <ArrowRight size={16}/></button></div>:<>
        <div className="cart-lines">{cart.map((item)=><div className="cart-line" key={item.key}><img src={BASE+'images/'+item.image} alt=""/><div className="cart-line-info"><b>{item.name}</b><small>{item.size} · {item.sugar} sugar · {item.creamer?'Creamy':'No creamer'}</small><strong>{money(item.price)}</strong></div><div className="quantity-control"><button onClick={()=>setQuantity(item.key,-1)} aria-label="Remove one"><Minus size={13}/></button><b>{item.qty}</b><button onClick={()=>setQuantity(item.key,1)} aria-label="Add one"><Plus size={13}/></button></div></div>)}</div>
        <div className="checkout-card"><div className="checkout-row"><span>Subtotal</span><b>{money(subtotal)}</b></div><div className="checkout-row"><span>Pickup</span><b className="green-text">Free</b></div><div className="checkout-total"><span>Total</span><b>{money(subtotal)}</b></div><div className="payment-methods" role="radiogroup" aria-label="Choose payment method">
          <label className={'payment-choice ' + (paymentMethod === 'bkash' ? 'choice-active' : '')}>
            <input type="radio" name="paymentMethod" value="bkash" checked={paymentMethod === 'bkash'} onChange={() => { setPaymentMethod('bkash'); setPaymentError(''); }} />
            <span className="bkash-wordmark">bKash</span><span className="payment-choice-copy"><b>Pay with bKash</b><small>Secure wallet checkout</small></span><ShieldCheck size={17} className="payment-choice-icon" />
          </label>
          <label className={'payment-choice ' + (paymentMethod === 'cash' ? 'choice-active' : '')}>
            <input type="radio" name="paymentMethod" value="cash" checked={paymentMethod === 'cash'} onChange={() => { setPaymentMethod('cash'); setPaymentError(''); }} />
            <span className="cash-wordmark"><CreditCard size={19}/></span><span className="payment-choice-copy"><b>Cash at machine</b><small>Pay by inserting banknotes</small></span>
          </label>
        </div>
        {paymentError && <div className="payment-error" role="alert">{paymentError}</div>}
        <button className="primary-button wide" disabled={paymentBusy} onClick={paymentMethod === 'bkash' ? payWithBkash : placePreviewOrder}>
          {paymentBusy ? <><LoaderCircle size={16} className="spin"/> Connecting to bKash…</> : paymentMethod === 'bkash' ? <>Continue to bKash <ArrowRight size={17}/></> : <>Continue with cash <ArrowRight size={17}/></>}
        </button>
        <p className="preview-disclaimer">bKash payments are only confirmed after the server verifies the transaction with bKash. Cash checkout remains preview-only until the note validator is connected.</p></div>
      </>}</div>}
      {drawer==='tracking'&&<div className="drawer-body">{tracking?<div className="tracking-card"><div className="tracking-top"><span className="order-code">ORDER {tracking.id}</span><span className={tracking.mode === 'bkash' ? 'paid-tag' : 'demo-tag'}>{tracking.mode === 'bkash' ? String(tracking.state || 'PENDING').toUpperCase() : 'PREVIEW'}</span></div><h3>Your coffee moment is on its way.</h3><p className="tracking-lede">This is a local preview order. Live machine tracking will appear here after the device API is connected.</p><div className="eta-card"><span className="eta-icon"><Clock3 size={20}/></span><div><small>ESTIMATED PICKUP</small><b>5–10 min</b></div><span className="eta-status">Demo</span></div><div className="timeline">{['Order received','Payment at machine','Preparing your coffee','Ready for pickup'].map((step,index)=><div className={`timeline-step ${index===0?'done':''}`} key={step}><span className="timeline-marker">{index===0?<Check size={12}/>:index+1}</span><div><b>{step}</b><small>{index===0?'Preview order saved on this device':index===1?'Waiting for note validator integration':index===2?'Waiting for machine connection':'Live pickup status will appear here'}</small></div></div>)}</div><div className="tracking-total"><span>{tracking.items.reduce((n,item)=>n+item.qty,0)} items · {money(tracking.total)}</span><b>FINGEEN Lab</b></div><button className="secondary-button wide" onClick={()=>setDrawer('')}>Back to menu <ArrowRight size={16}/></button></div>:<div className="empty-state"><span className="empty-cup"><PackageCheck size={30}/></span><h3>No orders just yet.</h3><p>Your orders will appear here after you place one.</p><button className="primary-button" onClick={()=>setDrawer('')}>Browse coffee <ArrowRight size={16}/></button></div>}{orders.length>1&&<div className="previous-orders"><b>Recent preview orders</b>{orders.slice(0,4).map((order)=><button key={order.id} onClick={()=>setActiveOrder(order)}><span>{order.id}<small>{new Date(order.createdAt).toLocaleDateString()}</small></span><strong>{money(order.total)}</strong><ChevronRight size={16}/></button>)}</div>}</div>}
      {drawer==='profile'&&<div className="drawer-body"><div className="profile-card"><div className="profile-avatar"><Coffee size={26}/></div><h3>Your coffee corner</h3><p>Keep your favourite drinks close. Sign-in and saved preferences will be connected to the customer API in the next integration step.</p><div className="profile-stat"><span>Saved drinks</span><b>{saved.length}</b></div><div className="profile-stat"><span>Preview orders</span><b>{orders.length}</b></div><div className="profile-stat"><span>Pickup point</span><b>FINGEEN Lab</b></div><button className="secondary-button wide" onClick={()=>setDrawer('')}>Back to menu <ArrowRight size={16}/></button></div></div>}
    </aside></div>}
    {toast&&<div className="toast"><CheckCircle2 size={17}/>{toast}</div>}
    <div className="demo-ribbon"><span/> PREVIEW BUILD · LIVE MACHINE API NOT CONNECTED</div>
  </div>;
}
export default App;
