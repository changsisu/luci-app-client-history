'use strict';
'require view';
'require rpc';
/* CLIENT_HISTORY_UI */
return view.extend({
  render:function(){
    const root=document.createElement('section');
    const methods={manage:["op","arg"],devices:[],settings:[],traffic:['start','end'],history:['start','end'],observations:['start','end'],
      set_settings:['retention'],set_profile:["mac","alias_hex","icon","favourite"],set_alias:['mac','alias_hex'],device_history:['mac','before']};
    const calls={};
    for(const method of Object.keys(methods)){
      calls[method]=rpc.declare({object:'client-history',method,params:methods[method],nobatch:true});
    }
    mountHistory(root,(method,args)=>calls[method](...methods[method].map(k=>args[k])));
    return root;
  },
  handleSaveApply:null,handleSave:null,handleReset:null
});
