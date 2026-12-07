if (!Array.prototype.flatMap) Array.prototype.flatMap = function(fn){return [].concat.apply([],this.map(fn))};
if (!Array.prototype.flat) Array.prototype.flat = function(){return [].concat.apply([],this)};
if (!Array.prototype.at) Array.prototype.at = function(i){return this[i<0?this.length+i:i]};
if (!Object.fromEntries) Object.fromEntries = function(items){var r={};for(var entry of items)r[entry[0]]=entry[1];return r};
if (!Object.hasOwn) Object.hasOwn = function(obj,k){return Object.prototype.hasOwnProperty.call(obj,k)};
if (!String.prototype.replaceAll) String.prototype.replaceAll = function(s,r){return this.split(s).join(r)};
