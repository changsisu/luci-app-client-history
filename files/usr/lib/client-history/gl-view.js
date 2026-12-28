module.exports = (function () {
  'use strict';
  /* CLIENT_HISTORY_UI */
  return {
    name:'clienthistory',
    render(h){return h('section');},
    mounted(){
      this._stopHistory=mountHistory(this.$el,(method,args)=>
        window.$rpcRequest('call',['sid','clienthistory',method,args]));
    },
    beforeDestroy(){if(this._stopHistory)this._stopHistory();}
  };
})();
