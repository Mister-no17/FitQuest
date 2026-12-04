import { Capacitor } from '@capacitor/core'
import { SecureStorage } from '@capnative/capacitor-secure-storage'

/** One-time cleanup for keys entered in older FitQuest builds. */
export async function removeGroqKey(){
  if(Capacitor.isNativePlatform())await SecureStorage.remove({key:'fitquest.groq.api-key'}).catch(()=>{})
}
