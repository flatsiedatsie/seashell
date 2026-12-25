"""Seashell API handler."""


import codecs
import os
import sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib'))
import json
#from time import sleep
import time
import functools
import datetime
import subprocess
import threading

try:
    from gateway_addon import APIHandler, APIResponse
    #print("succesfully loaded APIHandler and APIResponse from gateway_addon")
except:
    print("Import APIHandler and APIResponse from gateway_addon failed. Use at least WebThings Gateway version 0.10")

print = functools.partial(print, flush=True)



_TIMEOUT = 3

_CONFIG_PATHS = [
    os.path.join(os.path.expanduser('~'), '.webthings', 'config'),
]

if 'WEBTHINGS_HOME' in os.environ:
    _CONFIG_PATHS.insert(0, os.path.join(os.environ['WEBTHINGS_HOME'], 'config'))



class SeashellAPIHandler(APIHandler):
    """Seashell API handler."""

    def __init__(self, verbose=False):
        """Initialize the object."""
        #print("INSIDE API HANDLER INIT")
        try:
            manifest_fname = os.path.join(
                os.path.dirname(__file__),
                '..',
                'manifest.json'
            )            
            #self.adapter = adapter
            #print("ext: self.adapter = " + str(self.adapter))

            #print("Starting Seashell")

            with open(manifest_fname, 'rt') as f:
                manifest = json.load(f)


            self.messages = []
            self.messages_lock = threading.Lock()
            
            self.DEBUG = False
            
            self.running = True
            self.shell = None
            
            
            APIHandler.__init__(self, manifest['id'])
            self.manager_proxy.add_api_handler(self)
            

            
            
            
            
            if self.DEBUG:
                print("self.manager_proxy = " + str(self.manager_proxy))
                print("Created new API HANDLER: " + str(manifest['id']))
        except Exception as e:
            print("Failed to init UX extension API handler: " + str(e))
        

        
        
        
        

    def handle_request(self, request):
        """
        Handle a new API request for this handler.

        request -- APIRequest object
        """
        
        try:
        
            if request.method != 'POST':
                print("Warning: received non-post request")
                return APIResponse(status=404)
            
            if request.path == '/run' or request.path == '/restart' or request.path == '/poll':

                if self.DEBUG:
                    print("API got request at: " + str(request.path))

                try:
                   
                    if request.path == '/run':
                        state = False
                        latest_messages = []
                        try:
                            if 'command' in request.body:
                                # run() returns False when the command could not be written
                                # to the shell (e.g. the shell process has died)
                                state = self.run(str(request.body['command']))
                            
                                latest_messages = self.get_messages()
                            
                            return APIResponse(
                              status=200,
                              content_type='application/json',
                              content=json.dumps({'state':state,'messages':latest_messages}),
                            )
                        except Exception as ex:
                            if self.DEBUG:
                                print("caught error running command: " + str(ex))
                            return APIResponse(
                              status=500,
                              content_type='application/json',
                              content=json.dumps({'state':False,'message':'Error running command: ' + str(ex)}),
                            )
                            
                    elif request.path == '/poll':
                        latest_messages = self.get_messages()
                        return APIResponse(
                          status=200,
                          content_type='application/json',
                          content=json.dumps({'state':True,'messages':latest_messages}),
                        )
                        
                    elif request.path == '/restart':
                        self.restart()
                        return APIResponse(
                          status=200,
                          content_type='application/json',
                          content=json.dumps({'state':True,'message':'Restarting'}),
                        )
                        
                    else:
                        return APIResponse(
                          status=500,
                          content_type='application/json',
                          content=json.dumps({'state':False,'message':'invalid api endpoint'}),
                        )
                        
                except Exception as ex:
                    if self.DEBUG:
                        print("caught general error in api: " + str(ex))
                    return APIResponse(
                      status=500,
                      content_type='application/json',
                      content=json.dumps({'state':False,'message':'500 - caught error'}),
                    )
                    
            else:
                return APIResponse(status=404)
                
        except Exception as e:
            print("Failed to handle UX extension API request: " + str(e))
            return APIResponse(
              status=500,
              content_type='application/json',
              content=json.dumps({'state':False,'message':'500 - caught general API error'}),
            )
        
        
        
        
    # Returns the messages that have not been sent to the frontend yet
    def get_messages(self):
        with self.messages_lock:
            latest_messages = self.messages
            self.messages = []
        return latest_messages


    def add_message(self, message):
        with self.messages_lock:
            self.messages.append(message)



    def run(self, command=None):
        
        
        """
        try:
            if self.shell == None:
                 print("Starting SSH connection first")
                 ssh_cmd = 'ssh -vvv -i your_ssh_key -o BatchMode=yes -p 22 user@server_address 2> /dev/null'
                 subprocess.run(ssh_cmd, shell=True)

        except subprocess.CalledProcessError as e:
             raise SystemExit(e)
        """
        
        
        
        try:
            
            if command == None:
                print("run: error, no (valid) command provided")
                return False
            
            if self.DEBUG:
                print("run: command: " + str(command))
            
            #if self.shell == None:
            #    self.shell = subprocess.Popen(['/bin/bash'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
            
            # If the shell process has exited (e.g. the user typed "exit"), discard the
            # dead shell so the next command starts a fresh one instead of failing silently
            if self.shell != None and self.shell.poll() != None:
                if self.DEBUG:
                    print("run: previous shell process has exited, discarding it")
                self.shell = None

            if self.shell == None:
                self.shell = subprocess.Popen(["bash"], stderr=subprocess.PIPE, shell=False, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
                shell = self.shell

                def read_output(pipe, message_type):
                    # A read can end halfway through a multi-byte character, so an incremental decoder is
                    # needed. Output that is not text at all must not stop the reader either.
                    decoder = codecs.getincrementaldecoder('utf-8')(errors='replace')
                    try:
                        while self.running:
                            msg = pipe.read1(4096)
                            text = decoder.decode(msg, final=not msg)
                            if text:
                                self.add_message({'type':message_type,'content':text})
                            if not msg:
                                # EOF: the shell process has exited. Stop reading instead of
                                # looping over empty reads forever.
                                break
                            time.sleep(0.0001)
                    except Exception as ex:
                        print("Error reading " + str(message_type) + " of shell: " + str(ex))
                    if self.DEBUG:
                        print("reading " + str(message_type) + " stopped")

                self.stdout_thread = threading.Thread(target=read_output, args=(shell.stdout, 'stdout'))
                self.stdout_thread.daemon = True
                self.stdout_thread.start()
                
                self.stderr_thread = threading.Thread(target=read_output, args=(shell.stderr, 'stderr'))
                self.stderr_thread.daemon = True
                self.stderr_thread.start()

            #print("messages length before: " + str(len(self.messages)))
            #if len(self.messages):
            #    print("last message appended before: " + str(self.messages[ len(self.messages) - 1]))
            #self.messages.append({'timestamp':time.time(),'type':'stdin','content':str(command)})
            #if len(self.messages):
            #    print("last message appended after: " + str(self.messages[ len(self.messages) - 1]))
            #print("messages length after: " + str(len(self.messages)))
            
            #time.sleep(0.0001)
            
            self.shell.stdin.write((str(command) + '\n').encode())
            self.shell.stdin.flush()
            return True
                
            #os.system(command)
            #stdout = proc.communicate('ls -lash')
            #run_result = self.shell.communicate(command)
            #run_result = run_command(command)
            #print("run result = " + str(run_result))
            #return run_result.replace('\n', '<br />')
        except Exception as ex:
            print("caught error in run: " + str(ex))
            if self.shell is not None:
                try:
                    self.shell.kill()
                except Exception:
                    pass
                self.shell = None
            return False


    def restart(self):
        if self.DEBUG:
            print("Restarting gateway")
        try:
            self.add_message({'timestamp':time.time(),'type':'meta','content':'-- RESTARTING CANDLE CONTROLLER --'})
            
            os.system('sudo systemctl restart webthings-gateway.service &') 
        except Exception as e:
            print("Error rebooting: " + str(e))



    def unload(self):
        if self.DEBUG:
            print("Shutting down Seashell adapter")
        self.running = False
        if self.shell is not None:
            try:
                self.shell.terminate()
            except Exception:
                pass
            self.shell = None
        return True


def run_command(cmd, timeout_seconds=60):
    try:
        
        p = subprocess.run(cmd, timeout=timeout_seconds, stdout=subprocess.PIPE, stderr=subprocess.PIPE, shell=True, universal_newlines=True)

        if p.returncode == 0:
            return p.stdout  + '\n' + "Command success" #.decode('utf-8')
            #yield("Command success")
        else:
            if p.stderr:
                return "Error: " + str(p.stderr)  + '\n' + "Command failed"   #.decode('utf-8'))

    except Exception as ex:
        print("Error running command: "  + str(ex))
        