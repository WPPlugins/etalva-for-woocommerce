// Limit searches to this tab and this account/store. Blocked storage must not break a table.
export function tableState(name,scope=document.querySelector('header[data-account]')?.dataset.account){
 const key='etalva:table:1:'+scope+':'+name
 return {
  read(){
   try{return JSON.parse(sessionStorage.getItem(key))??{}}
   catch{return {}}
  },
  save(data){
   try{sessionStorage.setItem(key,JSON.stringify(data))}catch{}
  }
 }
}

export function rememberFilters(name,fields,apply){
 const state=tableState(name)
 const {values}=state.read()
 if(Array.isArray(values)){
  fields.forEach((field,index)=>{
   field.value=values[index]??''
   if(field.selectedIndex===-1)field.selectedIndex=0
  })
  apply()
 }
 function remember(){
  state.save({values:fields.map(field=>field.value)})
 }
 for(const field of fields)field.addEventListener('input',remember)
}
