(function() {
  class Seashell extends window.Extension {
    constructor() {
      super('seashell');
      this.addMenuEntry('Seashell');

	  this.recent_commands = [];
	  this.received_messages = [];
	  
	  this.debug = false;
	  
	  this.candle_ascii = String.raw`


             .
           .....
       ..:::::::::.. 
    ..:::::: # ::::::..
  ..:::::: ====== :::::..
 ..::::: ========== ::::..
..::::: ==== |\ ==== ::::..
.::::: ==== /%#| ==== :::..
.::::: === |&@/ ==== :::::.
..::::: ===_\|_==== :::::..
 ..::::: /| .:. | :::::...
  ..:::: || .:. | ::::...
   ...:: (| .:. | ::....
     .... | .:. | ....
	 


	  `





	  this.waiting_for_poll_response = 0;
	  
	  this.recent_commands_index = 0;
	  
	  let stored_commands = localStorage.getItem("extension_seashell_recent_commands");
	  if(typeof stored_commands == 'string'){
		  try{
		  	  const parsed_commands = JSON.parse(stored_commands);
		  	  if(Array.isArray(parsed_commands)){
		  		  this.recent_commands = parsed_commands.filter((command) => typeof command == 'string');
		  	  }
		    }
		    catch(err){
		  	  console.error("seashell: could not load recent commands: ", err);
		    }
	  }
	  
      this.content = '';
      fetch(`/extensions/${this.id}/views/content.html`)
        .then((res) => res.text())
        .then((text) => {
          this.content = text;
		  if( document.location.href.endsWith("seashell") ){
		  	this.show();
		  }
        })
        .catch((e) => console.error('Failed to fetch content:', e));
    }


    show() {
        if(this.content == ''){
			//console.log("- show: empty content, aborting");
			return;
        }
		
        // Show can be called multiple times, so make sure there is only ever one interval
        this.stop_polling();

        this.view.innerHTML = this.content;

		const history_button_el = this.view.querySelector('#extension-seashell-history-button');
        const command_el = this.view.querySelector('#extension-seashell-command');
		const pipe_button_el = this.view.querySelector('#extension-seashell-pipe-buton');
        const run_button_el = this.view.querySelector('#extension-seashell-run-button');
        //const pre = this.view.querySelector('#extension-seashell-response-data');
		const content = this.view.querySelector('#extension-seashell-content');
		const title_el = this.view.querySelector('#extension-seashell-title');
        //const restart_button_el = this.view.querySelector('#extension-seashell-restart-button');
		
		const recent_commands_el = this.view.querySelector('#extension-seashell-recent-commands');
		
		if(!content){
    		console.error("seashell show: missing HTML elements? aborting");
    		return
		}
		
		if(title_el){
			title_el.addEventListener('click', () => {
				this.view.querySelector('#extension-seashell-messages-container').textContent = this.candle_ascii;
        	});
		}
		
	  
		history_button_el.addEventListener('click', () => {
			if(this.debug){
				console.log("seashell: clicked on history button");
			}
			if(recent_commands_el.classList.contains('extension-seashell-hidden')){
				recent_commands_el.classList.remove('extension-seashell-hidden');
			}
			else{
				recent_commands_el.classList.add('extension-seashell-hidden');
			}
        });

	  
	  	pipe_button_el.addEventListener('click', () => {
			command_el.value = command_el.value + ' | ';
        });
	  
        run_button_el.addEventListener('click', () => {
			this.run_command(command_el.value);
			command_el.value = '';
        });
		
		command_el.addEventListener('keypress', (e) => {
			if (e.key === 'Enter') {
				this.run_command(command_el.value);
				command_el.value = '';
			}
		});
		
		command_el.addEventListener('keydown', (e) => {
			if (e.key === 'ArrowUp') {
				
				e.preventDefault();
				if(this.recent_commands.length){
					this.recent_commands_index++;
					if(this.recent_commands_index > this.recent_commands.length){
						this.recent_commands_index = 0;
						command_el.value = ''
					}
					else{
						command_el.value = this.recent_commands[ this.recent_commands.length - this.recent_commands_index ];
					}
					if(this.debug){
						console.log("this.recent_commands_index: ", this.recent_commands_index);
					}
				}
				
			}
			if (e.key === 'ArrowDown') {
				
				if(this.recent_commands.length){
					this.recent_commands_index--;
					if(this.recent_commands_index <= 0){
						this.recent_commands_index = 0;
						command_el.value = '';
					}
					else{
						command_el.value = this.recent_commands[ this.recent_commands.length - this.recent_commands_index ];
					}
					if(this.debug){
						console.log("this.recent_commands_index: ", this.recent_commands_index);
					}
				}
				
			}
		});
		
		/*
      	restart.addEventListener('click', () => {
        	//content.innerHTML = '<h2>Restarting...</h2><p>This page will reload automatically in 30 seconds. Or <a href="/" style="color:white">click here</a> to try now.</p>';
		
			pre.innerHTML = "Restarting..";
		
			window.API.postJson(
          		`/extensions/seashell/api/run`,
          		{'command': 'sudo systemctl restart webthings-gateway.service &'}
        	).then((body) => {
          	//pre.innerHTML = body; //JSON.stringify(body, null, 2);
		  	pre.textContent = "Restarting...";
        	}).catch((e) => {
		  	pre.textContent = "Restarting...";
			);
		
      	});
		*/
	  
	  
		let content_el = this.view.querySelector('#extension-seashell-content-container');
		if(content_el){
			this.poll_interval = setInterval(() => {
			
				if(location.pathname == "/extensions/seashell"){
					if(this.waiting_for_poll_response == 0){
						this.do_poll();
					}
					else{
						this.waiting_for_poll_response++;
						if(this.waiting_for_poll_response > 60){
							// The response never came. Try again.
							this.waiting_for_poll_response = 0;
						}
						if(this.debug){
							console.log("seashell debug: waiting_for_poll_response: ", this.waiting_for_poll_response);
						}
					}
					
				}
				else{
					
					if(this.debug){
						console.log("seashell debug: user navigated away from Seashell addon. Stopping Seashell interval");
					}
					this.stop_polling();
					this.view.innerHTML = '';
				}
				
				
				
			
			},1000);
		}
	  
	  	this.generate_recent_commands_list();

    }
	
	
	stop_polling(){
		if(this.poll_interval){
			clearInterval(this.poll_interval);
			this.poll_interval = null;
		}
	}


	hide(){
		setTimeout(() => {
			try{
				// The user may have already returned to this page
				if( !location.pathname.endsWith("/extensions/seashell") ){
					if(this.debug){
						console.log("seashell debug: user navigated away from Seashell addon. Stopping Seashell interval");
					}
					this.stop_polling();
					this.view.innerHTML = "";
				}
			}
			catch(err){
				console.error("seashell addon: caught error in hide: ", err);
			}
		},5000);
	}
	
	
	run_command(command){
		const message_container_el = this.view.querySelector('#extension-seashell-messages-container');
		if( typeof command == 'string' && command.trim() != ''){ // Make sure the user inputted something. Python will also sanitize.
	    	
			if(this.debug){
				console.log("in run_command.  command: ", command);
			}
			
			if(!message_container_el){
				console.error("seashell: message container element is missing");
				return
			}

			if(command == 'clear' || command == 'reset'){
				message_container_el.innerHTML = '';
				return
			}

			if(this.recent_commands.indexOf(command) == -1){
				this.recent_commands.push(command);
				this.generate_recent_commands_list(); // also limits the length to 10 commands
				localStorage.setItem("extension_seashell_recent_commands", JSON.stringify(this.recent_commands));
			}
			
			this.generate_messages([{'timestamp':Date.now()/1000,'type':'stdin','content':command}]);
			
			window.API.postJson(
		          `/extensions/seashell/api/run`,
		          {'command': command}
		    )
			.then((body) => {
				if(this.debug){
					console.log("seashell debug: run command response body: ", body);
				}
				if(typeof body.messages != 'undefined'){
					this.generate_messages(body.messages);
				}
					if(body.state === false){
						this.generate_messages([{'type':'stderr','content':'The command could not be run. ' + (typeof body.message == 'string' ? body.message : 'Please try again.')}]);
					}
		    }).catch((err) => {
				console.error("seashell: caught error calling run_command.  command,err: ",command, err);
					this.generate_messages([{'type':'stderr','content':'The command could not be sent to the controller.'}]);
		    });
		}
		else{
			if(this.debug){
				console.error("seashell debug: run_command: invalid command provided: ", typeof command, command);
			}
		}
		
		this.recent_commands_index = 0;
		
		if(message_container_el){
			message_container_el.scrollTop = message_container_el.scrollHeight;
		}
		
	}
	
	
	do_poll(){
		if(this.debug){
			//console.log("seashell debug: in do_poll");
		}
		
		if(document.hidden || document.msHidden || document.webkitHidden || document.mozHidden){
			return
		}
		
		this.waiting_for_poll_response++;
		
		window.API.postJson(`/extensions/seashell/api/poll`)
		.then((body) => {
			this.waiting_for_poll_response = 0;
			if(this.debug){
				//console.log("seashell debug: poll response: ", body);
			}
			if(typeof body.messages != 'undefined'){
				this.generate_messages(body.messages);
			}
			
			
		})
		.catch((err) => {
			this.waiting_for_poll_response = 0;
			if(this.debug){
				console.error("seashell debug: caught error calling polling api ", err);
			}
		});

	}
	
	
	generate_messages(messages=[]){
		if(this.debug){
			//console.log("seashell debug: in generate_messages.  messages: ", messages);
		}
		try{
			if(typeof messages != 'undefined' && Array.isArray(messages) && messages.length){
				const message_container_el = this.view.querySelector('#extension-seashell-messages-container');
				for(let m = 0; m < messages.length; m++){
					if(this.debug){
						console.log("seashell debug: message ", messages[m]);
					}
					if(typeof messages[m]['type'] == 'string' && typeof messages[m]['content'] == 'string'){
					
						let message_el = document.createElement('div');
						message_el.classList.add('extension-seashell-message');
					
						message_el.classList.add('extension-seashell-message-' + messages[m]['type']);
					
						message_el.textContent = messages[m]['content'];
					
						message_container_el.prepend(message_el);
					}
				
				}
			}
		}
		catch(err){
			if(this.debug){
				console.error("seashell debug: caught error in generate_messages: ", err);
			}
		}
		
	}
	
	
	generate_recent_commands_list(){
		if(this.recent_commands.length){
			
			const recent_commands_el = this.view.querySelector('#extension-seashell-recent-commands');
			const command_el = this.view.querySelector('#extension-seashell-command');
			
			recent_commands_el.innerHTML = '';
		
			while (this.recent_commands.length > 10){
				if(this.debug){
					console.log("seashell debug: pruning old recent command: ", this.recent_commands[0] );
				}
				this.recent_commands.shift();
			}
		
			for(let rc = 0; rc < this.recent_commands.length; rc++){
			
				let command_item_el = document.createElement('div');
				command_item_el.classList.add('extension-seashell-recent-command-item');
				
				let command_item_text_el = document.createElement('div');
				command_item_text_el.classList.add('extension-seashell-recent-command-item-text');
				command_item_text_el.textContent = this.recent_commands[rc];
				command_item_text_el.addEventListener('click', () => {
					recent_commands_el.classList.add('extension-seashell-hidden');
					command_el.value = this.recent_commands[rc];
				});
				command_item_el.appendChild(command_item_text_el);
				
				let command_item_run_el = document.createElement('div');
				command_item_run_el.classList.add('extension-seashell-recent-command-item-run-button');
				command_item_run_el.textContent = 'Run';
				command_item_run_el.addEventListener('click', () => {
					recent_commands_el.classList.add('extension-seashell-hidden');
					this.run_command(this.recent_commands[rc]);
				});
				command_item_el.appendChild(command_item_run_el);
				
				recent_commands_el.appendChild(command_item_el);
				
				
				
			}
		}
	}
	
	
	
  }

  new Seashell();

	
})();


