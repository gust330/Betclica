// Loaded only by the owned browser-test server. No real native/provider HTTP.
import {nativeFixture,nativeFetch} from './kalshi.js';
const upstream=globalThis.fetch,native=nativeFetch(nativeFixture());
globalThis.fetch=(input,options)=>new URL(typeof input==='string'||input instanceof URL?input:input.url).origin==='https://external-api.kalshi.com'?native.fetch(input):upstream(input,options);
