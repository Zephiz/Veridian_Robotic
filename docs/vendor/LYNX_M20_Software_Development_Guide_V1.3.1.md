Software Development Guide

Version: V1.3.1-0

Content

1 Inspection Communication Protocol

1.1 Protocol Overview

1.1.1 Protocol Hierarchies

1.1.2 Protocol Port Number

1.1.3 Interaction Mechanism

1.1.4 Application Protocol Data Unit

1.1.5 Protocol Header Structure

1.1.6 ASDU Structure

1.2 ASDU Message Set (Control Type)

1.2.1 Heartbeat

1.2.2 Usage Mode

1.2.3 Motion State

1.2.4 Gait Switching

1.2.5 Motion Control (Axis Command)

1.2.6 Flashlight

1.2.7 Custom Lighting Effects

1.2.8 Autonomous Charging

1.2.9 Set the Sleep Mode and Settings

1.2.10 GPS Time Synchronization

1.2.11 External Time Synchronization

1.3 ASDU Message Set (Status Type)

1.3.1 Obtain Real-time State

1.3.1.1 Basic Status Report

1.3.1.2 Motion Control Status Report

1.3.1.3 Device State Report

1.3.2 Obtain Abnormal Status

1.3.3 Query the Sleep Mode and Settings Information

1.4 ASDU Message Set (Inspection Type)

1.4.1 Location Initialization and Reset

1.4.2 Obtain location information in the map coordinate system

1.4.3 Obtain perception software status information in navigation

1.4.4 Issue Navigation Task

1.4.5 Cancel Navigation Task

1.4.6 Query the Execution State of Navigation Task

1.4.7 Navigation Abnormal Status Notifications

1.5 ASDU Message Set (General Protocol Interface Call Status Response)

2 ROS2 Topics

2.1 Topics of Sensor Driver

2.2 Motion-related Topics

2.2.1 Motion State Switching

2.2.2 Gait Switching

2.2.3 Obtain Basic Motion State and Gait

2.3 Velocity-related Topics

2.3.1 Issue velocity commands for navigation planning

2.4 Autonomous Charging-related Topics

Appendix 1: UDP Sample Code

Appendix 2: Robot Service Status Inquiry and Management Method

---

# 1 Inspection Communication Protocol

## 1.1 Protocol Overview

This protocol is based on the TCP or UDP (selectable according to specific development needs) and applies to the communication between the robot and the host computer (external board card or system).

### 1.1.1 Protocol Hierarchies

The layer of this protocol in OSI model, and the data structure of protocol stack, as shown in Table below:

|  |  |
| --- | --- |
| Inspection Protocol | Application layer (layer 7) |
| TCP/IP or UDP/IP protocol | Transport layer (layer 4) |
| Network layer (layer 3) |
| Ethernet | Link layer (layer 2) |
| Physical layer (layer 1) |
| Notes: Layer 5 and layer 6 are not used | |

### 1.1.2 Protocol Port Number

When using this protocol, the robot is the TCP/UDP server, and the host computer (external board card or system) is the TCP/UDP client. The UDP server address and port number for the protocol is 10.21.31.103:30000, and the TCP server address and port number is 10.21.31.103:30001.

### 1.1.3 Interaction Mechanism

As shown in Figure below, this protocol uses the request/response mechanism. The host computer can actively issue the requests such as data query and control command to the robot, then robot responds to some of the requests.

[figure]

### 1.1.4 Application Protocol Data Unit

This protocol, APDU (Application Protocol Data Unit), adopts the structure of "Protocol Header + ASDU (Application Service Data Unit)", and each APDU can carry 1 ASDU.

[figure]

### 1.1.5 Protocol Header Structure

The length of the protocol header is fixed to 16 bytes, as shown in Table below.

|  |  |  |  |  |
| --- | --- | --- | --- | --- |
| No. | Content | Length | Value | Remarks |
| 1 | Synchronization character | 1 | 0xeb | Fixed |
| 2 | Synchronization character | 1 | 0x91 | Fixed |
| 3 | Synchronization character | 1 | 0xeb | Fixed |
| 4 | Synchronization character | 1 | 0x90 | Fixed |
| 5 | Length | 2 |  | The length of the ASDU byte segment in APDU, which is in little endian, with the low bytes first. The maximum length of ASDU is limit to 65,535 bytes. |
| 6 | Message ID | 2 |  | The unique identifier of each frame of the message, used to identify the corresponding relationship between the request frame and the response frame. The value is controlled by the requester, and the response frame replies with the same value.  It increments from 0, then starts at 0 again after reaching 65,535.  It is in little endian, with the low bytes first. |
| 7 | ASDU Structure | 1 |  | ASDU data format type identification bit;  When using XML format, the value is 0x00;  When using JSON format, the value is 0x01. |
| 8 | Reserved | 7 | 0x00 | Reserve 7 bytes |

### 1.1.6 ASDU Structure

The ASDU data content of this protocol is in JSON/XML format (Refer to Section "1.1.5 Protocol Header Structure"; must be specified in the protocol header), containing the following general fields:

|  |  |
| --- | --- |
| Field | Meaning |
| Type | Message type |
| Command | Message command code |
| Time | Message sending time (local time zone),  with the format of: YYYY-MM-DD HH:MM:SS |
| Items | Parameters of the message |

[Notes] It is recommended to use JSON format, which has faster processing performance and more comprehensive data structures for ASDU, and supports more message types.

There is a JSON ASDU case:
{
"PatrolDevice": {
"Type": 1002,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
}
}
}

There is an XML ASDU case:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1002</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:00</Time>
<Items/>
</PatrolDevice>

---

## 1.2 ASDU Message Set (Control Type)

### 1.2.1 Heartbeat

You can send heartbeat commands to the robot by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 100 | 100 | Heartbeat |

[Notes] It is recommended to send this command at a frequency of no less than 1 Hz. The robot will report real-time status and abnormal status information to the IP and port that continuously sends heartbeat commands. For details, please refer to Section "1.3 ASDU Message Set (Status Type)".

JSON request:
{
"PatrolDevice": {
"Type": 100,
"Command": 100,
"Time": "2023-01-01 00:00:00",
"Items": {
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>100</Type>
<Command>100</Command>
<Time>2023-01-01 00:00:00</Time>
<Items/>
</PatrolDevice>

In this request message, the Items field does not contain any parameter item.

### 1.2.2 Usage Mode

You can switch the usage mode of the robot by this request and determine whether the operation was successful by referring to the response information in Section "1.3 ASDU Message Set (Status Type)".

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1101 | 5 | Usage Mode Switching |

JSON request:
{
"PatrolDevice": {
"Type": 1101,
"Command": 5,
"Time": "2023-01-01 00:00:00",
"Items": {
"Mode": 0
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1101</Type>
<Command>5</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<Mode>0</Mode>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Mode | The usage mode of the robot | int | Regular Mode = 0  Navigation Mode = 1  Assist Mode = 2 |

[Notes] In regular mode, axis commands are supported (refer to Section "1.2.5 Motion Control (Axis Command)"). In navigation mode, navigation tasks are supported.

### 1.2.3 Motion State

You can switch the motion state information of the robot by this request and determine whether the operation was successful by referring to the response information in Section "1.3 ASDU Message Set (Status Type)".

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 2 | 22 | Motion State Switching |

JSON request:
{
"PatrolDevice": {
"Type": 2,
"Command": 22,
"Time": "2023-01-01 00:00:00",
"Items": {
"MotionParam": 0
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>2</Type>
<Command>22</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<MotionParam>0</MotionParam>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| MotionParam | Robot motion state[1] | int | Idle = 0  Stand = 1  Soft Emergency Stop = 2  Power-on Damping = 3  Sit = 4  RL Control = 17 |

[1] The conversion relationship of the robot's motion state is shown in the figure below:

![](./O1CN01AWm7cN1MFXHBTnAGm_!!6000000001405-2-tps-144-144.png)

There is no content in the whiteboard, click to start creating

RL Control State

Power-on

Damping State

Sit-to-Stand

State

Standard Motion State

Agile Motion State

Idle State

Sitting State

Stand-to-Sit

State

Soft Emergency STOP State

[Stand] Command

Start Robot

[Stand] Command

[Sit] Command

Automaticaly enters

after 3 seconds

Automaticaly enters

Automaticaly

enters

[Notes] In Agile Motion Mode, gait speed responds more effectively, making it suitable for navigation and other autonomous algorithm development.

### 1.2.4 Gait Switching

You can switch the gait of the robot by this request and determine whether the operation was successful by referring to the response information in Section "1.3 ASDU Message Set (Status Type)".

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 2 | 23 | Gait Switching |

JSON request:
{
"PatrolDevice": {
"Type": 2,
"Command": 23,
"Time": "2023-01-01 00:00:00",
"Items": {
"GaitParam": 0
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>2</Type>
<Command>23</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<GaitParam>0</GaitParam>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| GaitParam | Robot gait | int | Basic (Standard Motion State) = 0x1001  Stair (Standard Motion Mode) =0x1003  Flat (Agile Motion Mode) = 0x3002  Stair (Agile Motion Mode) = 0x3003  Posture (Six-Axis Attitude Control) = 0xf001 |

[Notes] Different motion modes support different gaits. When switching gaits, the robot will automatically switch to the corresponding motion mode. Likewise, when switching motion modes, the robot will automatically switch to the default gait for that mode. For details on motion modes, refer to Section "1.2.3 Motion State".

### 1.2.5 Motion Control (Axis Command)

You can control the motion of the robot by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 2 | 21 | Motion Control |

[Notes] This command is only supported in Regular Mode.

JSON request:
{
"PatrolDevice": {
"Type": 2,
"Command": 21,
"Time": "2023-01-01 00:00:00",
"Items": {
"X": 0.0,
"Y": 0.0,
"Z": 0.0,
"Roll": 0.0,
"Pitch": 0.0,
"Yaw": 0.0
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>2</Type>
<Command>21</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<X>0.0</X>
<Y>0.0</Y>
<Z>0.0</Z>
<Roll>0.0</Roll>
<Pitch>0.0</Pitch>
<Yaw>0.0</Yaw>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| X | Forward and backward speed | float | [-1,1] (Values between [-1,1] represent the ratio of the current command speed to the maximum speed, 1 and -1 indicate moving forward or backward at maximum speed) |
| Y | Left and right movement speed | float | [-1,1] (Values between [-1,1] represent the ratio of the current command speed to the maximum speed, 1 and -1 indicate moving left or right at maximum speed) |
| Z | Vertical movement speed | float | [-1,1] (Values between [-1,1] represent the ratio of the current command speed to the maximum speed, 1 and -1 indicate upward and downward movement at maximum speed) |
| Roll | Roll angle | float | [-1,1] (Values between [-1,1] represent the ratio of the current command speed to the maximum speed, the sign of each parameter value is defined according to the right-hand coordinate system) |
| Pitch | Pitch angle | float | [-1,1] (Values between [-1,1] represent the ratio of the current command speed to the maximum speed, the sign of each parameter value is defined according to the right-hand coordinate system) |
| Yaw | Yaw angle | float | [-1,1] (Values between [-1,1] represent the ratio of the current command speed to the maximum speed, the sign of each parameter value is defined according to the right-hand coordinate system) |

The positive directions for the robot's movement and rotation are shown in the diagram below:

[figure]

[Notes] Recommended frequency for translation/rotation control: 20 Hz. Only X, Y, and Yaw are effective in RL control state.

[Notes] The six-axis gait can only be adjusted when the robot is stationary, and all six degrees of freedom (X, Y, Z, Roll, Pitch, Yaw) are effective only in this gait.

### 1.2.6 Flashlight

You can turn the robot's front and rear lights on or off by this request and determine whether the operation was successful by referring to the response information in Section "1.3 ASDU Message Set (Status Type)".

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1101 | 2 | Flashlight |

JSON request:
{
"PatrolDevice": {
"Type": 1101,
"Command": 2,
"Time": "2023-01-01 00:00:00",
"Items": {
"Front": 0,
"Back": 0
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1101</Type>
<Command>2</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<Front>0</Front>
<Back>0</Back>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Front | Front flashlight of the robot | int | Light off= 0  Light on= 1 |
| Back | Back flashlight of the robot |

### 1.2.7 Custom Lighting Effects

You can customize the lighting effect modes of the robot's front and rear lights by this request.

Note: The rear light cannot be configured independently; the front and rear lights must be configured individually via the two elements in the Led array.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1101 | 14 | Custom Lighting Effects |

JSON request:
{
"PatrolDevice": {
"Type": 1101,
"Command": 14,
"Time": "2023-01-01 00:00:00",
"Items": {
"CustomMode": true,
"Led": [
{
"Type": 0,
"Color": [1],
"Cycle": 1
},
{
"Type": 0,
"Color": [2],
"Cycle": 1
}
]
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1101</Type>
<Command>14</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<CustomMode>1</CustomMode>
<Led>
<Type>0</Type>
<Color>1</Color>
<Cycle>1</Cycle>
</Led>
<Led>
<Type>0</Type>
<Color>2</Color>
<Cycle>1</Cycle>
</Led>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| CustomMode | Custom lighting mode switch | bool | Enable custom mode = true  Disable = false |
| Led[0] | Headlight configuration | object | Configure headlight effects |
| Led[1] | Taillight configuration | object | Configure taillight effects |
| Led[].Type | Lighting mode | int | Solid = 0  Filling flowing effect = 1  Moving flowing effect = 2  Breathing effect = 4  Single-color flashing = 5 |
| Led[].Color | Light color | array<int> | Black = 0  White = 1  Green = 2  Blue = 3 |
| Led[].Cycle | Cycle duration | int | The duration required for one complete light change cycle. Effective only in breathing and flashing modes |

### 1.2.8 Autonomous Charging

You can initiate autonomous charging of the robot by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 2 | 24 | Autonomous Charging |

JSON request:
{
"PatrolDevice":{
"Type":2,
"Command":24,
"Time":"2023-01-01 00:00:00",
"Items":{
"Charge":1
}
}
}

XML request:
<PatrolDevice>
<Type>2</Type>
<Command>24</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<Charge>1</Charge>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Charge | Robot charging status | int | Stop Charging = 0  Start Charging = 1  Clear Charging Status = 2 |

[Notes] After sending the autonomous charging request command with the parameter item Charge set to value 2 (clear charging state), the robot will forcibly cut off the charging current, forcibly reset the state, and clear related error records. This operation carries risks. Use with caution.

### 1.2.9 Set the Sleep Mode and Settings

You can set the current sleep mode settings of the robot by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1101 | 6 | Set Sleep Mode Settings |

JSON request:
{
"PatrolDevice":{
"Type":1101,
"Command":6,
"Time":"2023-01-01 00:00:00",
"Items":{
"Sleep":true,
"Auto":true,
"Time":5
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1101</Type>
<Command>6</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<Sleep>true</Sleep>
<Auto>true</Auto>
<Time>5</Time>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Sleep | Sleep Mode Setting | bool | Enable sleep mode = true  Exit sleep mode = false |
| Auto | Automatic sleep switch: whether to automatically enter sleep mode after no messages have been sent for a period of time | bool | Yes = true  No = false |
| Time | Waiting time before entering sleep mode after no messages are sent (effective only when automatic sleep is enabled) | int | [5, 30] |

### 1.2.10 GPS Time Synchronization

You can enable the GPS time synchronization feature by this request. Once enabled, the robot will use GPS satellite time as the reference to synchronize the system time across all host machines. This feature is disabled by default.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1101 | 16 | GPS Time Synchronization |

JSON request:
{
"PatrolDevice": {
"Type": 1101,
"Command": 16,
"Time": "2023-01-01 00:00:00",
"Items": {
"Enable": true,
"Interval": 12
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1101</Type>
<Command>16</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<Enable>1</Enable>
<Interval>12</Interval>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Enable | Enable GPS time synchronization | bool | Once enabled, the robot will automatically synchronize at the configured interval upon receiving a valid GPS time signal |
| Interval | Synchronization interval | int |  |

[Notes] When this interface is enabled, it will acquire GPS time, calculate the time zone based on GPS coordinates, and then convert it to local standard time.

[Notes] This feature is not available in areas with weak GPS signals, such as indoors. If time correction is required, it is recommended to use "External Time Synchronization" instead.

### 1.2.11 External Time Synchronization

Users can use this request to set the external time as the system time and synchronize it to all hosts.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1101 | 15 | System Time Synchronization |

JSON request:
{
"PatrolDevice":{
"Type": 1101,
"Command": 15,
"Time": "2023-01-01 00:00:00",
"Items":{
"Time": "2023-01-01 00:00:00"
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1101</Type>
<Command>15</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<Time>2023-01-01 00:00:00</Time>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Time | External time to be synchronized to all core hosts of the entire device | string | Data format: "YYYY-MM-DD HH:MM:SS" |

---

## 1.3 ASDU Message Set (Status Type)

### 1.3.1 Obtain Real-time State

The robot will actively report status information to the IP address and port that sent the heartbeat command (refer to section "1.2.1 Heartbeat").

#### 1.3.1.1 Basic Status Report

This message type is actively reported at 2 Hz, you can obtain the current basic status of the robot through the response of this message type.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1002 | 6 | Obtain Basic Status |

JSON response:
{
"PatrolDevice": {
"Type": 1002,
"Command": 6,
"Time": "2023-01-01 00:00:00",
"Items": {
"BasicStatus": {
"MotionState": 0,
"Gait": 0,
"Charge":0,
"HES"：0,
"ControlUsageMode"：0,
"Direction"：0,
"OOA"：0,
"PowerManagement"：0,
"Sleep"：0,
"Version"：STD
}
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1002</Type>
<Command>6</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<BasicStatus>
<MotionState>0</MotionState>
<Gait>0</Gait>
<Charge>0</Charge>
<HES>0</HES>
<ControlUsageMode>0</ControlUsageMode>
<Direction>0</Direction>
<OOA>0</OOA>
<PowerManagement>0</PowerManagement>
<Sleep>0</Sleep>
<Version>STD</Version>
</BasicStatus>
</Items>
</PatrolDevice>

The Items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| MotionState | Robot motion state[[1]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#motionstate) | int | Idle = 0  Stand = 1  Soft Emergency Stop = 2  Power-on Damping = 3  Sitting = 4  RL Control = 17 |
| Gait | Robot gait | int | Basic (Standard Motion State) = 0x1001  Stair (Standard Motion State) = 0x1002  Flat (Agile Motion State) = 0x3002  Stair (Agile Motion State) = 0x3003 |
| Charge | Robot charging status | int | Idle = 0  Enter charge dock = 1  Charging = 2  Exiting charge dock = 3  Robot error = 4  Robot is on the dock but not charged = 5 |
| HES | Hard emergency stop status | int | Not triggered = 0  triggered = 1 |
| ControlUsageMode | Robot control usage mode | int | Regular mode = 0  Navigation mode = 1  Assist mode = 2 |
| Direction | The robot's forward direction[2] | int | Front = 0  Back = 1 |
| OOA | Obstacle avoidance status in assist mode | int | Not started = 0  Idle = 1  Obstacle avoidance not triggered=2  Active obstacle avoidance = 3 |
| PowerManagement | Power management mode | int | Regular mode = 0  Single battery mode = 1 |
| Sleep | Robot Sleep States | int | Not sleeping = 0  Sleeping = 1  Entering sleep = 2 |
| Version | Device version | / | Lynx M20 = STD  Lynx M20 Pro = PRO |

[2] The robot's forward direction is defined as the movement direction when a positive X-axis velocity is commanded. If the forward direction is set to "Back", the side with the Hard Emergency Stop is considered forward direction.

#### 1.3.1.2 Motion Control Status Report

This message type is actively reported at 10 Hz, you can obtain the current motion control status of the robot through the response of this message type.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1002 | 4 | Obtain Motion Control Status |

JSON response:
{
"PatrolDevice":{
"Type":1002,
"Command":4,
"Time":"2023-01-01 00:00:00",
"Items":{
"MotionStatus": {
"Roll": 0.0,
"Pitch": 0.0,
"Yaw": 0.0,
"OmegaZ": 0.0,
"LinearX": 0.0,
"LinearY": 0.0,
"Height": 0.0,
"Payload": 0.0,
"RemainMile": 0.0
},
"MotorStatus": {
"Joint":[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],
"LeftFrontHipX": 0.0,
"LeftFrontHipY": 0.0,
"LeftFrontKnee": 0.0,
"LeftFrontWheel": 0.0,
"RightFrontHipX": 0.0,
"RightFrontHipY": 0.0,
"RightFrontKnee": 0.0,
"RightFrontWheel": 0.0,
"LeftBackHipX": 0.0,
"LeftBackHipY": 0.0,
"LeftBackKnee": 0.0,
"LeftBackWheel": 0.0,
"RightBackHipX": 0.0,
"RightBackHipY": 0.0,
"RightBackKnee": 0.0,
"RightBackWheel": 0.0
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1002</Type>
<Command>4</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<MotionStatus>
<Roll>0.0</Roll>
<Pitch>0.0</Pitch>
<Yaw>0.0</Yaw>
<OmegaZ>0.0</OmegaZ>
<LinearX>0.0</LinearX>
<LinearY>0.0</LinearY>
<Height>0.0</Height>
<Payload>0.0</Payload>
<RemainMile>0.0</RemainMile>
</MotionStatus>
<MotorStatus>
<joint>0.0</joint>
<joint>0.0</joint>
<joint>0.0</joint>
<joint>0.0</joint>

...#16个元素对应16个关节
<LeftFrontHipX>0.0</LeftFrontHipX>
<LeftFrontHipY>0.0</LeftFrontHipY>
<LeftFrontKnee>0.0</LeftFrontKnee>
<LeftFrontWheel>0.0</LeftFrontWheel>
<RightFrontHipX>0.0</RightFrontHipX>
<RightFrontHipY>0.0</RightFrontHipY>
<RightFrontKnee>0.0</RightFrontKnee>
<RightFrontWheel>0.0</RightFrontWheel>
<LeftBackHipX>0.0</LeftBackHipX>
<LeftBackHipY>0.0</LeftBackHipY>
<LeftBackKnee>0.0</LeftBackKnee>
<LeftBackWheel>0.0</LeftBackWheel>
<RightBackHipX>0.0</RightBackHipX>

In this response message, the Items field contains the MotionStatus and MotorStatus parameter groups:

The MotionStatus parameter group provides feedback on the motion status of the robot:

|  |  |  |
| --- | --- | --- |
| Parameters | Meaning | Type |
| Roll/Pitch/Yaw | The posture angle of robot (rad) | float |
| OmegaZ | Z-axis angular velocity of robot (rad/s) | float |
| LinearX / LinearY | X-axis/Y-axis linear velocity of robot (m/s) | float |
| Height | The height of the robot (m) | float |
| Payload | Invalid parameter | / |
| RemainMile | Estimated remaining range (km) | float |

The MotorStatus[3] parameter group provides feedback on the motion status of each joint of the robot:

|  |  |  |
| --- | --- | --- |
| Parameters | Meaning | Type |
| Joint | Robot joint angle / rotational speed(rad rad/s) | array<float> |
| \*HipX | Angle of hip joint for abduction and adduction (rad) | float |
| \*HipY | Angle of hip joint for flexion and extension (rad) | float |
| \*Knee | Angle of knee joint (rad) | float |
| \*Wheel | Speed of wheel joint (rad/s) | float |

[3] In the MotorStatus parameter group:

●

Joint is an array of length 16, representing in order: LeftFrontHipX, LeftFrontHipY, LeftFrontKnee, LeftFrontWheel, RightFrontHipX, RightFrontHipY, RightFrontKnee, RightFrontWheel, LeftBackHipX, LeftBackHipY, LeftBackKnee, LeftBackWheel, RightBackHipX, RightBackHipY, RightBackKnee, RightBackWheel.

●

The asterisk (\*) to the left of other parameters indicates omitted position identifiers. Left/Right denotes the left/right side, with the left side being the battery compartment side. Front/Back denotes the front/back side, with the back side being the side with the hard emergency stop button. For example, LeftBackHipX represents the left rear lateral joint, and its parameter value is the angle of that joint. The naming and meaning of other parameters follow the same pattern.

#### 1.3.1.3 Device State Report

This message type is actively reported at 2 Hz, you can obtain the current device state of the robot through the response of this message type.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1002 | 5 | Obtain Device state |

JSON response:
{
"PatrolDevice": {
"Type": 1002,
"Command": 5,
"Time": "2023-01-01 00:00:00",
"Items": {
"BatteryList":[
{
"Voltage":0.0,
"BatteryLevel":100.0,
"battery\_temperature":0.0,
"charge":false,
"serial":"xxx"
},
{
"Voltage":0.0,
"BatteryLevel":100.0,
"battery\_temperature":0.0,
"charge":false,
"serial":"xxx"
}
],
"BatteryStatus": {
"VoltageLeft": 0.0,
"VoltageRight": 0.0,
"BatteryLevelLeft": 0.0,
"BatteryLevelRight": 0.0,
"battery\_temperatureLeft": 0.0,
"battery\_temperatureRight": 0.0,
"chargeLeft":false,
"chargeRight":false
},
"DeviceTemperature": {
"Motor": [0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],
"Driver": [0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],
"LeftFrontHipXMotor": 0.0,

XML response:
<PatrolDevice>
<Type>1002</Type>
<Command>5</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<BatteryList>
<Voltage>0.0</Voltage>
<BatteryLevel>100.0</BatteryLevel>
<battery\_temperature>0.0</battery\_temperature>
<charge>false</charge>
<serial>xxx</serial>
</BatteryList>
<BatteryList>
<Voltage>0.0</Voltage>
<BatteryLevel>100.0</BatteryLevel>
<battery\_temperature>0.0</battery\_temperature>
<charge>false</charge>
<serial>xxx</serial>
</BatteryList>
<BatteryStatus>
<VoltageLeft>0.0</VoltageLeft>
<VoltageRight>0.0</VoltageRight>
<BatteryLevelLeft>0.0</BatteryLevelLeft>
<BatteryLevelRight>0.0</BatteryLevelRight>
<battery\_temperatureLeft>0.0</battery\_temperatureLeft>
<battery\_temperatureRight>0.0</battery\_temperatureRight>
<chargeLeft>false</chargeLeft>
<chargeRight>false</chargeRight>
<serialLeft></serialLeft>
<serialRight></serialRight>
</BatteryStatus>
<DeviceTemperature>
<Motor>0</Motor>
<Motor>0</Motor>
<Motor>0</Motor>
<Motor>0</Motor>

In this response message, the Items field contains seven parameter groups: BatteryList, BatteryStatus, DeviceTemperature, Led, GPS, DevEnable and CPU.

The BatterySList parameter group returns battery status information：

|  |  |
| --- | --- |
| Parameters | Meaning |
| BatterySList[0] | Rear battery status |
| BatterySList[1] | Front battery status |

Each parameter item in the BatterySList group contains the following sub-items:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Voltage | Voltage of the battery (V) | float |  |
| BatteryLevel | Percentage of remaining battery power (%) | int | [0,100] |
| battery\_temperature | Temperature of battery (℃) | float |  |
| charge | Charging status of battery | bool | true = charging, false = not charging |

---

The BatteryStatus[4] parameter group provides feedback on the status of batteries of the robot:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Voltage\* | Voltage of the battery (V) | float |  |
| BatteryLevel\* | Percentage of remaining battery power (%) | float | [0,100] |
| Battery\_temperature\* | Temperature of battery (℃) | float |  |
| Charge\* | Charging status of battery | bool | true = Charging  false = Not Charging |

[4] The asterisk (\*) to the right of the parameter item indicates the position of the omitted parameter name. The right side is the side closer to the hard emergency stop button. For example, ‘BatteryLevelRight’ refers to the remaining battery percentage on the right side (the side closer to the hard emergency stop button). The meanings of other parameters follow the same principle.

---

The DeviceTemperature[5] parameter group provides feedback on the temperature information of each joint motor and driver:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Motor | Temperature of motor (℃) | array<float> |  |
| Driver | Temperature of driver (℃) | array<float> |  |
| \*Motor | Temperature of motor (℃) | float |  |
| \*Driver | Temperature of driver (℃) | float |  |

[5] In the DeviceTemperature parameter group:

●

Motor and Driver are arrays of length 16, representing in order: LeftFrontHipX, LeftFrontHipY, LeftFrontKnee, LeftFrontWheel, RightFrontHipX, RightFrontHipY, RightFrontKnee, RightFrontWheel, LeftBackHipX, LeftBackHipY, LeftBackKnee, LeftBackWheel, RightBackHipX, RightBackHipY, RightBackKnee, RightBackWheel — these are the temperature information of the motors and drivers of the corresponding joints.

●

The asterisk (\*) on the left side of each parameter item indicates omitted parameter name information. Please refer to [3] in "Motion Control Status Reporting" to determine the joint name. For example, RightFrontKneeDriver refers to the right front knee joint driver, and the parameter value indicates the temperature information of the right front knee joint driver. The names and meanings of other parameters follow the same principle.

---

The LED parameter group provides feedback on the front and back flashlight status of the robot:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Fill:Front / Back | Status of front / back flashlight | int | Off = 0, On = 1 |

---

The GPS parameter group provides feedback satellite positioning module positioning data:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Latitude | Latitude of the robot in the world coordinate system (deg) | float | Positive values indicate north of the equator; Negative values indicate south of the equator. |
| Longitude | Longitude of the robot in the world coordinate system (deg) | float | Positive values indicate east of the prime meridian; Negative values indicate west of the prime meridian. |
| Speed | Ground speed (km/h) | float |  |
| Course | Robot course in the world coordinate system (deg) | float | The angle between the direction of travel and true north |
| FixQuality | Robot positioning quality | float | In general, a higher value corresponds to greater positioning accuracy |
| NumSatellites | Number of satellites involved in positioning | int |  |
| Altitude | Altitude of the robot (m) | float |  |
| PDOP | Position Dilution of Precision  Comprehensive indicator reflecting positioning accuracy | float | [0.5, 99.9]  A smaller value indicates higher precision. |
| HDOP | Horizontal Dilution of Precision  Reflects positioning accuracy in the horizontal direction | float |
| VDOP | Vertical Dilution of Precision  Reflects positioning accuracy in the vertical direction | float |
| VisibleSatellites | Total number of visible satellites | int |  |

---

The DevEnable parameter group provides feedback on the operating status of the robot's internal components. The meanings of some of the parameters are as follows:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Lidar:Front/Back | Front and back power switch | int | Off = 0  On = 1  Initializing = 2 |
| GPS | Satellite positioning module power switch | int | Off = 0, On = 1 |
| Video:Front/Back | Front and back camera power switch | int | Off = 0, On = 1 |

---

The CPU[6] parameter group provides feedback on the operating status of each CPU inside the robot:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Temperature | Maximum CPU temperature | float |  |
| FrequencyInt | Efficiency core (A55) usage (%) | float |  |
| FrequencyApp | Performance core (A76) usage (%) | float |  |

[6] In the CPU parameter group, AOS, NOS, and GOS correspond to the CPUs of the three hosts inside the robot, respectively. GOS is only effective on the Lynx M20 Pro.

### 1.3.2 Obtain Abnormal Status

You can obtain the current abnormal status information of the robot by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1002 | 3 | Obtain Abnormal Status |

[Notes] The response will actively report to the IP and port that sent the heartbeat command at a fixed frequency of 2 Hz, when the status changes (such as when an abnormal occurs or is resolved), the robot will perform an additional report.

JSON response:
{
"PatrolDevice": {
"Type": 1002,
"Command": 3,
"Time": "2023-01-01 00:00:00",
"Items": {
"ErrorList":[
{
"errorCode": errorCode,
"component": value
},
{
"errorCode": errorCode,
"component": value
},

…//Other omitted errors
]
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1002</Type>
<Command>3</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<ErrorList>
<errorCode>errorCode</errorCode>
<component>value</component>
</ErrorList>
<ErrorList>
<errorCode>errorCode</errorCode>
<component>value</component>
</ErrorList>
</Items>
</PatrolDevice>

In this response message, the items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| errorCode | Error code | int | Check the table below |
| component | Location of the component where the error occurred[[7]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#errorcodevalue) | int | Use bits as part numbers |

[7] Please refer to Section "1.3.1.2 Motion Control Status Reporting" for joint numbering, which follows the order of parameters in the <MotorStatus> group. Joints are numbered from low to high bits in the order of FL/FR/BL/BR + HipX/HipY/Knee/Wheel. For example, 0x21 (0000 0000 0010 0001) indicates that the 1st joint (bit 0, LeftFrontHipX) and the 6th joint (bit 5, RightFrontHipY) have errors corresponding to the errorCode. Other joint bits follow the same convention. For battery numbering, bit 0 represents the right-side battery (the side near the hardware emergency stop button), and bit 1 represents the left-side battery.

The meaning of the value of errorCode is shown in the following table:

|  |  |  |  |
| --- | --- | --- | --- |
| Value | Meaning | Value | Meaning |
| 0x8001 | Motor Temperature Warning | 0x8117 | Battery Cell Overvoltage Protection |
| 0x8002 | Motor Over-temperature Protection | 0x8118 | Battery Pack Overvoltage Protection |
| 0x8003 | Motor Temperature Critical Shutdown | 0x8119 | Battery Pack Undervoltage Protection |
| 0x8007 | Joint Driver Over-temperature | 0x8120 | Battery Charging Overcurrent Protection |
| 0x8008 | Driver Undervoltage Protection | 0x8121 | Battery Discharge Overcurrent Protection |
| 0x8009 | Driver Overvoltage Protection | 0x8122 | Short Circuit Protection |
| 0x8012 | Joint Driver Communication Timeout | 0x8123 | Battery Front-end Detection IC Error |
| 0x8016 | No Encoder Value | 0x8124 | Battery Software MOS Lock |
| 0x8020 | Driver Overcurrent Protection | 0x8125 | Battery Discharge Over-temperature Warning |
| 0x8021 | Temperature Sensor Disconnected | 0x8126 | Battery Discharge Low-temperature Warning |
| 0x8022 | Joint Angle Limit Exceeded | 0x8127 | Battery Charging Over-temperature Warning |
| 0x8024 | Joint Data is NaN | 0x8128 | Battery Charging Low-temperature Warning |
| 0x8025 | Joint Data Update Error | 0x8129 | Battery Output Minimum Voltage Warning |
| 0x8027 | Body Attitude Error | 0x8201 | CPU Usage Overload Warning |
| 0x8028 | Driver Status Error | 0x8202 | CPU Temperature Overheat Warning |
| 0x8029 | Motion Attitude Error | 0x8211 | CPU Usage Overload Protection |
| 0x8030 | Joint Driver Over-temperature Warning | 0x8212 | CPU Temperature Overheat Protection |
| 0x8102 | Low Battery Warning | 0x8501 | Retrieving positioning data timeout during autonomous charging |
| 0x8103 | Protected Battery Level | 0x8502 | Failed to enable Reflector localization algorithm during autonomous charging |
| 0x8106 | Battery Output Minimum Voltage Protection | 0x8503 | Abnormal positioning information during autonomous charging |
| 0x8107 | Battery Discharge Over-temperature Protection | 0x8506 | No current at the charging dock during autonomous charging |
| 0x8108 | Battery Cell Undervoltage Protection | 0x8507 | Charging Obstacle Stop Error |
| 0x8112 | Battery Discharge Low-temperature Protection | 0x8509 | Dock entry timeout during autonomous charging |
| 0x8115 | Battery Charging Over-temperature Protection | 0x8510 | Dock withdrawal timeout during autonomous charging |
| 0x8116 | Battery Charge Low-temperature Protection |  |  |

### 1.3.3 Query the Sleep Mode and Settings Information

You can query the current sleep mode settings of the robot by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1101 | 7 | Obtain Sleep Mode Settings |

Request

JSON request:
{
"PatrolDevice": {
"Type": 1101,
"Command": 7,
"Time": "2023-01-01 00:00:00",
"Items": {
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1101</Type>
<Command>7</Command>
<Time>2023-01-01 00:00:00</Time>
<Items/>
</PatrolDevice>

In this request message, the Items field does not contain any parameter item.

Response

JSON response:
{
"PatrolDevice": {
"Type": 1101,
"Command": 7,
"Time": "2023-01-01 00:00:00",
"Items": {
"Sleep":0,
"Auto":true,
"Time":5
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1101</Type>
<Command>7</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<Sleep>0</Sleep>
<Auto>true</Auto>
<Time>5</Time>
</Items>
</PatrolDevice>

In this response message, the items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Sleep | Robot sleep mode | int | Sleep = 1  Awake = 0 |
| Auto | Whether to automatically enter sleep mode | bool | Automatically enter sleep mode after arrival time=true  Will not automatically enter sleep mode=false |
| Time | The waiting time before automatically entering sleep mode when no messages are received (minute) | int | [5, 30] |

---

## 1.4 ASDU Message Set (Inspection Type)

[Notes] The ASDU message set contained in this section is only supported by the M20 Pro. The M20 does not support the commands in this section.

### 1.4.1 Location Initialization and Reset

You can control robot to initialize and reset location by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 2101 | 1 | Location Initialization and Rest |

Request

JSON request:
{
"PatrolDevice": {
"Type": 2101,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
"PosX":0.0,
"PosY":0.0,
"PosZ":0.0,
"Yaw":0.0
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>2101</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<PosX>0.0</PosX>
<PosY>0.0</PosY>
<PosZ>0.0</PosZ>
<Yaw>0.0</Yaw>
</Items>
</PatrolDevice>

In this request message, the Items field contains the following parameters:

|  |  |  |
| --- | --- | --- |
| Parameters | Meaning | Type |
| PosX/PosY/PosZ | Coordinates that need to be repositioned in the map coordinate system[[8]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#mapcoor)(m) | float |
| Yaw | Attitude angle of the robot rotating around the Z-axis in the map coordinate system[[8]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#mapcoor)(rad) | float |

[8] The conversion formula for the robot position in Map Coordinate System and Pixel Coordinate System is as follows:
{xp=Pos⁡X−X0Res⁡yp=H−Pos⁡Y−Y0Res⁡(xp,yp are rounded down )\left\{\begin{array}{l}
x\_{p}=\frac{\operatorname{Pos} X-X 0}{\operatorname{Res}} \\
\\
y\_{p}=H-\frac{\operatorname{Pos} Y-Y 0}{\operatorname{Res}}
\end{array} \quad\left(x\_{p}, y\_{p} \text { are rounded down }\right)\right.⎩⎨⎧​xp​=ResPosX−X0​yp​=H−ResPosY−Y0​​(xp​,yp​ are rounded down )

|  |  |
| --- | --- |
| [figure] | [figure] |
| Map Coordinate System | Pixel Coordinate System |

(xp,yp)(x\_{p}, y\_{p})(xp​,yp​)

is the coordinate values in Pixel Coordinate System.The remaining parameter information is located in the occ\_grid.yaml file. Please refer to the

Software User Guide

 to view the parameters in the occ\_grid.yaml file in the map folder.

Response

JSON response:
{
"PatrolDevice": {
"Type": 2101,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
"ErrorCode":0
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>2101</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<ErrorCode>1</ErrorCode>
</Items>
</PatrolDevice>

In this response message, the items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| ErrorCode | The result of executing the location initialization command | int | Success = 0  Failure = 1 |

[Notes] Since relocalization takes time, the initialization positioning command immediately returns "0" (indicating successful execution). This does not affect the actual positioning. It is recommended to check the positioning status via the "Get Perception Software Status in Navigation" interface after 5 seconds.

### 1.4.2 Obtain location information in the map coordinate system

You can obtain the robot's current location information in the map coordinate system by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1007 | 2 | Obtain location information in the map coordinate system |

Request

JSON request:
{
"PatrolDevice": {
"Type": 1007,
"Command": 2,
"Time": "2023-01-01 00:00:00",
"Items": {
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1007</Type>
<Command>2</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
</Items>
</PatrolDevice>

In this request message, the Items field does not contain any parameter item.

Response

JSON response:
{
"PatrolDevice": {
"Type": 1007,
"Command": 2,
"Time": "2023-01-01 00:00:00",
"Items": {
"Location":1,
"PosX":0.0,
"PosY":0.0,
"PosZ":0.0,
"Roll":0.0,
"Pitch":0.0,
"Yaw":0.0,
"Confidence":1.0,
"Relocation":1
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1007</Type>
<Command>2</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<Location>1</Location>
<PosX>0.0</PosX>
<PosY>0.0</PosY>
<PosZ>0.0</PosZ>
<Roll>0.0</Roll>
<Pitch>0.0</Pitch>
<Yaw>0.0</Yaw>
<Confidence>1.0</Confidence>
<Relocation>1.0</Relocation>
</Items>
</PatrolDevice>

In this response message, the items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Location | Location status | int | Normal location = 0  Location lost = 1 |
| PosX/Y/Z | Robot coordinates in the map coordinate system[[8]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#mapcoor)(m) | float |  |
| Roll/Pitch/Yaw | Robot attitude angle in the map coordinate system[[8]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#mapcoor)(rad) | float |  |
| Confidence | Localization Confidence | float | Range: 0~1. A higher value indicates greater localization confidence. |
| Relocation | Relocation Status | int | Default state = -1  Active (executing relocation) = 0  Idle (no relocation task) = 1  Relocation successful = 2  Relocation failed = 3  Canceling relocation = 4 |

### 1.4.3 Obtain perception software status information in navigation

You can obtain perception software status information in robot navigation by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 2002 | 1 | obtain perception software status information in navigation |

Request

JSON request:
{
"PatrolDevice": {
"Type": 2002,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>2002</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
</Items>
</PatrolDevice>

In this request message, the Items field does not contain any parameter item.

Response

JSON response:
{
"PatrolDevice": {
"Type": 2002,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
"Location":1,
"ObsState":0.0
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>2002</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<Location>1</Location>
<ObsState>0.0</ObsState>
</Items>
</PatrolDevice>

In this response message, the items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Location | Location status | int | Normal location = 0  Location lost = 1 |
| ObsState | Whether in obstacle state | int | Not in obstacle avoidance mode = 0  In obstacle avoidance mode = 1 |

### 1.4.4 Issue Navigation Task

You can issue the navigation task by this request, that is, go to a target point and execute the tasks at this target point.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1003 | 1 | Issue the navigation task |

[Notes] After receiving the request, and the robot will first execute the navigation task (successful/failed/cancelled) issued by user, then will send a response message to the client.

Request

JSON request:
{
"PatrolDevice": {
"Type": 1003,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
"Value": 0,
"MapID": 0,
"PosX": 0,
"PosY": 0,
"PosZ": 0,
"AngleYaw": 0,
"PointInfo": 0,
"Gait": 0,
"Speed": 0,
"Manner": 0,
"ObsMode": 0,
"NavMode": 0
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1003</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<Value>0</Value>
<MapID>0</MapID>
<PosX>0.0</PosX>
<PosY>0.0</PosY>
<PosZ>0.0</PosZ>
<AngleYaw>0.0</AngleYaw>
<PointInfo>0</PointInfo>
<Gait>0</Gait>
<Speed>0</Speed>
<Manner>0</Manner>
<ObsMode>0</ObsMode>
<NavMode>0</NavMode>
</Items>
</PatrolDevice>

In this request message, the Items field contains several parameters which can be used for setting the navigation tasks.

[Notes] The paramters are divided into two types: point parameter and path parameter. Point parameter defines the target point, such as the serial number <Value>, type <PointInfo>, position <PosX>/<PosY>/<PosZ>, orientation <AngleYaw> of the target point. Path parameter specifies robot's movement from current to target point, such as <Gait>, <Speed>, <Manner>, <ObsMode>, <NavMode> the robot used on the way to the target point.

The meaning of each parameter with their specific definitions is as follows:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Value | No. of the target point | int | Default value is 0 |
| MapID | No. of the grid map where the target point is located | int | Default value is 0 |
| PosX/PosY/PosZ | Position of the target point in Map Coordinate System (m) | float |  |
| AngleYaw | Orientation of the target point in Map Coordinate System (rad) | float |  |
| PointInfo | Type of the target point[[9]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#pointinfo) | int | Transition point = 0  Task point = 1  Charge point = 3 |
| Gait | Gait on the way to the target point[[10]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#gait) | int | Flat (Agile Motion Mode) = 0x3002  Stair (Agile Motion Mode) = 0x3003 |
| Speed | Velocity on the way to the target point | int | Normal speed = 0  Low speed = 1  High speed = 2 |
| Manner | Mode of motion on the way to the target point | int | Walk forward = 0  Walk backward = 1 |
| ObsMode | Whether to enable the navigation module to avoid obstacles when arriving at the target point[[11]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#obs) | int | Enable = 0  Disable = 1 |
| NavMode | Navigation mode on the way to the target point[[12]](https://alidocs.dingtalk.com/preview/content/word?timestamp=1796450985371&docKey=meonarbRErLXzqXx&scene=publish#navmode) | int | Straight = 0  Auto = 1 |

[9] There are four types of target points: transition point, task point and charge point.

1.

Transition point: Only used to overcome terrain and constrain paths with low positioning accuracy.

2.

Task point: With high precision in reaching the designated point. Once the robot arrives at the task point, it will stop moving to maintain its position for executing tasks such as recognizing meters during inspections, until receiving the request for next target point.

3.

Charge point: Only used to identify and locate the reflective piles in front of the charging dock. Once the robot arrives at the charge point, it will autonomously enter the charging dock and keep charging until receiving the next target point.

[10] For the gaits that can be performed in navigation:

1.

Flat Gait: Suitable for flat surfaces, grass terrain, and supports climbing slopes up to ≤30°;

2.

Stair Gait: Suitable for traversing obstacles such as slopes (≤30°) and stairs (≤25 cm).

[11] Whether the obstacle avoidance function of the navigation module is enabled or not, the obstacle avoidance function based on the local elevation map, as a safety module of the robot itself, will always remain enabled. When the obstacle avoidance function of the navigation is enabled, for Straight navigation, the robot will stop at an obstacle, and for Auto navigation, it behaves as obstacle avoidance.

[12] When using the Straight navigation, if two points cannot be planned globally in a straight line, the navigation task will fail. When using the Auto navigation, the path points should be set based on terrain complexity. The higher the terrain complexity, the higher the execution risk of the navigation path, and in this case, the more intensive target points should be set. Try to use multi-segment Straight navigation instead of Auto navigation.

[figure]

[Notes] When using Straight NavMode to control the robot climbing stairs , it is recommended to set the target point at least 45 cm beyond the edge of the last stair step. Additionally, the navigation system's ObsMode must be disabled.

[Notes] When using Auto NavMode, only Flat gait and Low Speed mode are supported.

Response

JSON response:
{
"PatrolDevice": {
"Type": 1003,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
"Value":0,
"Status":0,
"ErrorCode":0
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1003</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<Value>0</Value>
<Status>0</Status>
<ErrorCode>0</ErrorCode>
</Items>
</PatrolDevice>

In this response message, the items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Value | No. of the target point in navigation task | int | Correspond to the request for issuing the navigation task |
| Status | Execution state of navigation task | int | Idle = 0  Exiting charging station = 1  Navigation preprocessing = 2  Navigating = 3  Navigation complete = 4  Entering charging dock = 5  Paused = 0xff |
| ErrorCode | Error code | / | Check the table below |

The meaning of the value of ErrorCode is shown in the following table:

|  |  |  |  |
| --- | --- | --- | --- |
| Value | Meaning | Value | Meaning |
| 0 | Default value | 0xA34C | Navigation local planning failure |
| 0x2300 | Single point navigation task executed successfull | 0xA34D | Continuous navigation speed not updated |
| 0x2302 | Single point navigation task cancelled | 0xA34E | Failure to issue a task during autonomous charging process |
| 0x8605 | Move to Point Timeout | 0xA400 | Failed to Send Target Point to Local Navigation |
| 0xA301 | Abnormal motion state (soft stop or fall) | 0xA401 | Failed to Send Target Point to Global Navigation |
| 0xA302 | Battery level below 20% | 0xA402 | Failed to Cancel Local Navigation |
| 0xA303 | Motor overtemperature | 0xA403 | Failed to Cancel Global Navigation |
| 0xA305 | LiDAR Error (Not Started or No Point Cloud Data) | 0xA404 | Navigation Parameter Setting Failed |
| 0xA312 | Navigation module communication is abnormal, unable to issue tasks | 0xA405 | Local Navigation Module Abnormal, Restarted |
| 0xA313 | Location abnormal (over 30s) | 0xA406 | Local Navigation Module Abnormal: No Real-time Obstacle Map |
| 0xA314 | Terrain Map Error | 0xA407 | Local Navigation Module Abnormal: No Localization Data |
| 0xA327 | Gait Abnormal, Failed to Switch to Target Gait | 0xA408 | Global Navigation Module Abnormal, Restarted |
| 0xA328 | Control Mode Error, Not in Navigation Mode | 0xA409 | Global Navigation Module Abnormal: No Grid Map |
| 0xA341 | Failed to issue a new task while currently executing a task | 0xA40A | Global Navigation Module Abnormal: No Localization Data |
| 0xA343 | Failed to exit from charging dock | 0xA40B | Global Navigation Module Abnormal: Global Navigation Planning Failed |
| 0xA344 | Abnormality During Auto-Charging | 0xA40C | Global Navigation Module Abnormal: Target Point in Obstacle |
| 0xA345 | Autonomous charging execution failed | 0xA40D | Localization Module Abnormal, Restarted |
| 0xA349 | Map Switch Failed | 0xA40E | Localization Module Abnormal: Sensor Error |
| 0xA34B | Persistent stop at an obstacle | 0xA40F | Odometry Module Abnormal: Odometry Result Publish Time Error |

### 1.4.5 Cancel Navigation Task

You can cancel the navigation task that is being executed currently by this request, even if it terminates.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1004 | 1 | Cancel the navigation task |

Request

JSON request:
{
"PatrolDevice": {
"Type": 1004,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1004</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:00</Time>
<Items/>
</PatrolDevice>

In this request message, the Items field does not contain any parameter item.

Response

JSON response:
{
"PatrolDevice": {
"Type": 1004,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
"ErrorCode":0
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1004</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<ErrorCode>1</ErrorCode>
</Items>
</PatrolDevice>

In this response message, the items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| ErrorCode | Error code | int | Success = 0  Failure = 1 |

### 1.4.6 Query the Execution State of Navigation Task

You can query the execution state of navigation task by this request.

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| 1007 | 1 | Query execution state of navigation task |

Request

JSON request:
{
"PatrolDevice": {
"Type": 1007,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
}
}
}

XML request:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1007</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:00</Time>
<Items/>
</PatrolDevice>

In this request message, the Items field does not contain any parameter item.

Response

JSON response:
{
"PatrolDevice": {
"Type": 1007,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
"Value":0,
"Status":0,
"ErrorCode":0
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1007</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:01</Time>
<Items>
<Value>0</Value>
<Status>0</Status>
<ErrorCode>0</ErrorCode>
</Items>
</PatrolDevice>

In this response message, the items field contains the following parameters:

|  |  |  |  |
| --- | --- | --- | --- |
| Parameters | Meaning | Type | Value |
| Value | No. of the target point in navigation task | int | Correspond to the request for issuing the navigation task |
| Status | Execution state of navigation task | int | Idle = 0  Exiting charging station = 1  Navigation preprocessing = 2  Navigating = 3  Navigation complete = 4  Entering charging dock = 5  Paused = 0xff |
| ErrorCode | Error code | / | Check the table below |

The meaning of the value of ErrorCode is shown in the following table:

|  |  |  |  |
| --- | --- | --- | --- |
| Value | Meaning | Value | Meaning |
| 0 | Default value | 0xA34C | Navigation local planning failure |
| 0x2300 | Single point navigation task executed successfull | 0xA34D | Continuous navigation speed not updated |
| 0x2302 | Single point navigation task cancelled | 0xA34E | Failure to issue a task during autonomous charging process |
| 0x8605 | Move to Point Timeout | 0xA400 | Failed to Send Target Point to Local Navigation |
| 0xA301 | Abnormal motion state (soft stop or fall) | 0xA401 | Failed to Send Target Point to Global Navigation |
| 0xA302 | Battery level below 20% | 0xA402 | Failed to Cancel Local Navigation |
| 0xA303 | Motor overtemperature | 0xA403 | Failed to Cancel Global Navigation |
| 0xA305 | LiDAR Error (Not Started or No Point Cloud Data) | 0xA404 | Navigation Parameter Setting Failed |
| 0xA312 | Navigation module communication is abnormal, unable to issue tasks | 0xA405 | Local Navigation Module Abnormal, Restarted |
| 0xA313 | Location abnormal (over 30s) | 0xA406 | Local Navigation Module Abnormal: No Real-time Obstacle Map |
| 0xA314 | Terrain Map Error | 0xA407 | Local Navigation Module Abnormal: No Localization Data |
| 0xA327 | Gait Abnormal, Failed to Switch to Target Gait | 0xA408 | Global Navigation Module Abnormal, Restarted |
| 0xA328 | Control Mode Error, Not in Navigation Mode | 0xA409 | Global Navigation Module Abnormal: No Grid Map |
| 0xA341 | Failed to issue a new task while currently executing a task | 0xA40A | Global Navigation Module Abnormal: No Localization Data |
| 0xA343 | Failed to exit from charging dock | 0xA40B | Global Navigation Module Abnormal: Global Navigation Planning Failed |
| 0xA344 | Abnormality During Auto-Charging | 0xA40C | Global Navigation Module Abnormal: Target Point in Obstacle |
| 0xA345 | Autonomous charging execution failed | 0xA40D | Localization Module Abnormal, Restarted |
| 0xA349 | Map Switch Failed | 0xA40E | Localization Module Abnormal: Sensor Error |
| 0xA34B | Persistent stop at an obstacle | 0xA40F | Odometry Module Abnormal: Odometry Result Publish Time Error |

[Notes] If the query shows that the navigation task cannot be executed, please check whether the navigation program has not been started or it is abnormal.

### 1.4.7 Navigation Abnormal Status Notifications

Users can learn about navigation abnormal status via Toast notifications or pop-ups, thereby understanding the cause of the abnormality and taking appropriate actions.

The values of each status parameter and their meanings are shown in the following table:

|  |  |  |  |
| --- | --- | --- | --- |
| Value | Meaning | Value | Meaning |
| 0x0000 | Navigation Task Normal Status | 0xA34C | Navigation local planning failure |
| 0x2300 | Navigation Task Completed Normally | 0xA34D | Continuous Navigation Velocity Not Updated |
| 0x2302 | Navigation Task Cancelled by User | 0xA34E | Auto-Charging in Progress, Task Dispatch Failed or Charging Task Error |
| 0x8605 | Move to Point Timeout | 0xA400 | Failed to Send Target Point to Local Navigation |
| 0xA301 | Abnormal Motion State | 0xA401 | Failed to Send Target Point to Global Navigation |
| 0xA302 | Low Battery or Single Battery Mode | 0xA402 | Failed to Cancel Local Navigation |
| 0xA303 | Motor Status Abnormal | 0xA403 | Failed to Cancel Global Navigation |
| 0xA305 | LiDAR Error (Not Started or No Point Cloud Data) | 0xA404 | Navigation Parameter Setting Failed |
| 0xA312 | Planner Not Idle or Global Navigation State Abnormal | 0xA405 | Local Navigation Module Abnormal, Restarted |
| 0xA313 | Localization Error | 0xA406 | Local Navigation Module Abnormal: No Real-time Obstacle Map |
| 0xA314 | Terrain Map Error | 0xA407 | Local Navigation Module Abnormal: No Localization Data |
| 0xA327 | Gait Abnormal, Failed to Switch to Target Gait | 0xA408 | Global Navigation Module Abnormal, Restarted |
| 0xA328 | Control Mode Error, Not in Navigation Mode | 0xA409 | Global Navigation Module Abnormal: No Grid Map |
| 0xA341 | Navigation Task in Progress, Task Dispatch Failed | 0xA40A | Global Navigation Module Abnormal: No Localization Data |
| 0xA343 | Timeout Waiting to Exit Auto-Charging | 0xA40B | Global Navigation Module Abnormal: Global Navigation Planning Failed |
| 0xA344 | Abnormality During Auto-Charging | 0xA40C | Global Navigation Module Abnormal: Target Point in Obstacle |
| 0xA345 | Auto-Charging Execution Failed | 0xA40D | Localization Module Abnormal, Restarted |
| 0xA349 | Map Switch Failed | 0xA40E | Localization Module Abnormal: Sensor Error |
| 0xA34B | Local Navigation: Continuous Obstacle Avoidance | 0xA40F | Odometry Module Abnormal: Odometry Result Publish Time Error |

## 1.5 ASDU Message Set (General Protocol Interface Call Status Response)

This response message set corresponds one-to-one with the request message set and is automatically returned after a message request. Users can obtain the call status of the protocol interface through this response.

JSON response:
{
"PatrolDevice": {
"Type": 1007,
"Command": 1,
"Time": "2023-01-01 00:00:00",
"Items": {
"ErrorCode": 0,
"ErrorMessage": "Success"
}
}
}

XML response:
<?xml version="1.0" encoding="UTF-8"?>
<PatrolDevice>
<Type>1007</Type>
<Command>1</Command>
<Time>2023-01-01 00:00:00</Time>
<Items>
<ErrorCode>0</ErrorCode>
<ErrorMessage>Success</ErrorMessage>
</Items>
</PatrolDevice>

|  |  |  |
| --- | --- | --- |
| Type | Command | Message type |
| Same message type as the request | Same message command as the request | General Protocol Interface Call Status Response |

[Notes] For the protocols in "1 Inspection Communication Protocol", after a protocol request is issued, the returned General Protocol Interface Call Status Response message set corresponds one-to-one with the request message set. The `Type` and `Command` fields in the response message are identical to those in the original request.

In this response message, the items field contains the following parameters( ErrorMessage corresponds one-to-one with ErrorCode and serves as a supplementary description of ErrorCode ):

|  |  |  |
| --- | --- | --- |
| ErrorCode | ErrorMessage | Supplementary Description |
| 0x0000 | Success |  |
| 0xE001 | Unsupported data format | The sent data format is not supported (non-XML or JSON). |
| 0xE002 | Data parsing failed | Protocol format error: missing PatrolDevice, Items, Type, or Command. |
| 0xE003 | Unsupported protocol type | No protocol found corresponding to the specified Type and Command. |
| 0xE004 | Missing necessary fields | Missing protocol field. |
| 0xE005 | Mismatched data type |  |
| 0xE006 | Mismatched request client | For example, when sending axis commands, the commands sent within 2 seconds must originate from the same client. |
| 0xE007 | No operation permission |  |
| 0xE008 | Not allowed operation |  |
| 0xE009 | Operation failure |  |
| 0xE00A | Unsupported function | For example, the navigation function is supported only in the Pro version. |
| 0xE00B | Internal error | For example, internal file opening failure, internal file parsing failure, etc. |

[Notes] For other non-general ErrorCode values, please refer to the specific descriptions in the corresponding command sections.

---

# 2 ROS2 Topics

This section describes ROS2 topics in Lynx M20 robot, some topics use custom ROS 2 message types.

[Notes] Before using ROS2 tools to receive topics, check frequencies, etc., you need to source the environment variables with: `source /opt/robot/scripts/setup_ros2.sh`.

[Notes] Before using ROS 2 tools (e.g., for subscribing to topics, checking frequencies, etc.), it is mandatory to obtain administrative privileges via `su` to ensure that all relevant commands can be executed properly.

## 2.1 Topics of Sensor Driver

The topics in this section are all published to the topics upon robot power-up, and developers can subscribe to topics for sensor data.

|  |  |  |  |
| --- | --- | --- | --- |
| Topic Name | Description | Message Type | Frequency |
| /IMU | Generic format IMU data topic | sensor\_msgs/msg/Imu | 200Hz |
| /LIDAR/POINTS | Generic format point cloud data topic | sensor\_msgs/msg/PointCloud2 | 10Hz |

[Notes] The `/LIDAR/POINTS` topic depends on the `multicast-relay.service` service. If the topic has no data, please refer to Appendix 2 to check the service status and enable or disable the corresponding service as needed.

[Notes] You must obtain administrator (root) privileges via `su` to access data from the `/LIDAR/POINTS` topic.

[Notes] The `/LIDAR/POINTS` topic is restricted to transmission only by the robot’s host. If external access is required, please contact technical support.

---

## 2.2 Motion-related Topics

[Notes] The topics in this section depend on the `rl_deploy` service. If the topic message does not respond or topic messages cannot be received, please refer to Appendix 2 to check the service status and enable or disable the corresponding services as needed.

### 2.2.1 Motion State Switching

The topic is activated when the motion program is started, and developers can publish messages to the topic to switch the motion state.

|  |  |  |
| --- | --- | --- |
| Topic Name | Description | Message Type |
| /MOTION\_STATE | motion state[1] switching command | drdds/msg/MotionState |

The message type `drdds/msg/MotionState` for the topic `/MOTION_STATE` is a custom message type that contains `drdds::msg::MetaType` and `drdds::msg::MotionStateValue`:

MetaType header

uint64 frame\_id

Timestamp timestamp

int32 sec

uint32 nsec

MotionStateValue data

int32 state

The `state` field of the topic message that needs to be published to set different motion states is shown in the table below:

|  |  |
| --- | --- |
| State to Be Set | Field Value to Be Published |
| Idle | 0 |
| Stand | 1 |
| Soft Emergency Stop | 2 |
| Power-on Damping | 3 |
| Sit | 4 |
| RL Control | 17 |

[1] The conversion relationship of the robot's motion state is shown in the figure below:

[figure]

[Notes] After completing "Stand", switch to "RL Control" as soon as possible. In the RL control state, there are two modes: standard motion mode and agile motion mode. The standard motion mode is suitable for manual control, while the agile motion mode offers better gait speed response performance and is suitable for navigation and other autonomous algorithm development.

Developers who want to subscribe to the topic in their own programs need to define the structure of this custom message type in codes.

### 2.2.2 Gait Switching

The topic is activated when the motion program is started, and developers can publish messages to the topic to switch the gait.

|  |  |  |
| --- | --- | --- |
| Topic Name | Description | Message Type |
| /GAIT | gait switching command | drdds/msg/Gait |

The message type `drdds/msg/Gait` for the topic `/GAIT` is a custom message type that contains `drdds::msg::MetaType` and `drdds::msg::GaitValue`:

MetaType header

uint64 frame\_id

Timestamp timestamp

int32 sec

uint32 nsec

GaitValue data

uint32 gait

The `gait` field of the topic message that needs to be published to switch gait is shown in the table below:

|  |  |
| --- | --- |
| Gait to Be Set | Field Value to Be Published |
| Flat Gait (Agile Moton Mode) | 0x3002 |
| Stair Gait (Agile Moton Mode) | 0x3003 |
| Posture（Six-Axis Attitude Control） | 0xf001 |

Developers who want to subscribe to the topic in their own programs need to define the structure of this custom message type in codes.

### 2.2.3 Obtain Basic Motion State and Gait

This topic is published to the topics upon robot power-up, and developers can subscribe to this topic to obtain basic motion status and gait information.

|  |  |  |  |
| --- | --- | --- | --- |
| Topic Name | Description | Message Type | Frequency |
| /MOTION\_INFO | Basic motion state and gait of the robot | drdds/msg/MotionInfo | 20Hz |

The message type `drdds/msg/MotionInfo` for the topic `/MOTION_INFO` is a custom message type that contains `drdds::msg::MetaType` and `drdds::msg::MotionInfoValue`:

MetaType header

uint64 frame\_id

Timestamp timestamp

int32 sec

uint32 nsec

MotionInfoValue data

float32 vel\_x

float32 vel\_y

float32 vel\_yaw

float32 height

MotionStateValue data

int32 state

GaitValue data

uint32 gait

float32 payload

float32 remain\_mile

The detailed definitions of the fields in the message are shown in the table below:

|  |  |  |  |
| --- | --- | --- | --- |
| Field Name | Meaning | Type | Field Value Description |
| vel\_x | Forward/Backward Movement Speed(m/s) | float32 | Positive and negative values represent forward and backward speeds respectively |
| vel\_y | Left/Right Movement Speed(m/s) | float32 | Positive and negative values represent left and right movement speeds respectively |
| vel\_yaw | Horizontal Steering Speed(rad/s) | float32 | Positive and negative values represent counterclockwise and clockwise rotation speeds respectively |
| height | The height of the robot (m) | float32 |  |
| state | The motion state of the robot | int32 | Idle = 0  Stand = 1  Soft Emergency Stop = 2  Power-on Damping = 3  Sit = 4  RL Control = 17 |
| gait | The gait of the robot | uint32 | Basic (Standard Motion Mode) = 0x1001  Flat (Agile Moton Mode) = 0x3002  Stair (Agile Motion Mode) = 0x3003 |
| payload | Invalid parameter | / |  |
| remain\_mile | Estimated remaining range (km) | float32 |  |

[Notes] The standard motion mode is suitable for manual control. The agile motion mode offers better gait speed response performance and is suitable for navigation and other autonomous algorithm development.

Developers who want to subscribe to the topic in their own programs need to define the structure of this custom message type in codes.

---

## 2.3 Velocity-related Topics

### 2.3.1 Issue velocity commands for navigation planning

[Notes] When publishing this topic, potential conflicts may arise with the robot's built-in `planner` service. Please refer to Appendix 2 to disable the `planner` service.This topic also depends on the basic\_server service. If the velocity command does not take effect, please refer to Appendix 2 to check the service status and start or stop the corresponding service as needed. Furthermore, publishing this topic may conflict with the `charge_manager` service used by the robot's autonomous charging program. Avoid publishing this topic while the robot is executing an autonomous charging task, or refer to Appendix 2 to disable the `charge_manager` service to deactivate the autonomous charging function.

[Notes] This velocity topic is only effective when the robot is in navigation mode, and it is recommended to publish it at a fixed frequency of 10 Hz.

[Notes] During development, if the robot’s built-in localization service is not required, you can refer to Appendix 2 to stop or disable the `localization` service to save resources.

Developers can publish messages to the topic to issue velocity commands for navigation planning to control the robot's movement; and subscribe to the topic to obtain the velocity commands issued by the robot’s own navigation system.

|  |  |  |
| --- | --- | --- |
| Topic Name | Description | Message Type |
| /NAV\_CMD | Issue velocity commands for navigation planning | drdds::msg::NavCmd |

The message type `drdds/msg/NavCmd` for the topic `/NAV_CMD` is a custom message type that contains `drdds::msg::MetaType` and `drdds::msg::NavCmdValue`:

MetaType header

uint64 frame\_id

Timestamp timestamp

int32 sec

uint32 nsec

NavCmdValue data

float32 x\_vel

float32 y\_vel

float32 yaw\_vel

The meanings of the fields corresponding to the message content are shown in the table below:

|  |  |  |  |
| --- | --- | --- | --- |
| Field | Meaning | Type | Field Value Description |
| x\_vel | Forward/Backward Movement Speed(m/s) | float32 | Positive and negative values represent forward and backward speeds respectively |
| y\_vel | Left/Right Movement Speed(m/s) | float32 | Positive and negative values represent left and right movement speeds respectively |
| yaw-vel | Horizontal Steering Speed(rad/s) | float32 | Positive and negative values represent counterclockwise and clockwise rotation speeds respectively |

The positive directions for the robot's movement and rotation are shown in the diagram below:

[figure]

Developers who want to subscribe to the topic in their own programs need to define the structure of this custom message type in codes.

---

## 2.4 Autonomous Charging-related Topics

Developers can subscribe to this topic to obtain the robot's autonomous charging status for real-time monitoring of the charging process; and retrieve error codes when exceptions occur to facilitate fault diagnosis.

|  |  |  |
| --- | --- | --- |
| Topic Name | Description | Message Type |
| /CHARGE\_STATUS | Autonomous charging status | drdds/msg/StdStatus |

The message type `drdds/msg/StdStatus` for the topic`/CHARGE_STATUS` is a custom message type.

int32 state

uint32 error\_code

The autonomous charging statuses corresponding to the message content of the topic `/CHARGE_STATUS` are shown in the table below:

|  |  |  |  |  |  |
| --- | --- | --- | --- | --- | --- |
| Field Name | Meaning | Type | Field Value | Autonomous Charging Status | Error Condition |
| state | Autonomous Charging State | int32 | 0 | Idle | / |
| 1 | Navigating to dock | / |
| 2 | Charging | / |
| 3 | Exiting Dock | / |
| 4 | Robot Error | 0x1002 ~ 0x1008 |
| 5 | On Dock but No Current | 0x1007 |
| error\_code | Error Code | uint32 | 0 | Idle | Reset Operation / Initialization |
| 1 | Idle / Charging | Operation successful |
| 4098  (0x1002) | Robot Error | Timeout while searching for docking target point (reflector occlusion timeout) |
| 4099  (0x1003) | Robot Error | Failed to start reflector positioning algorithm |
| 4100  (0x1004) | Robot Error | Failed to search for docking target point (no reflector target point) |
| 4101  (0x1005) | Robot Error | Docking timeout |
| 4102  (0x1006) | Robot Error | Undocking timeout |
| 4103  (0x1007) | Robot Error | No current from charging dock |
| 4104  (0x1008) | Robot Error | Soft emergency stop triggered |

---

# Appendix 1: UDP Sample Code

UDP Sample Code

#include <iostream>

#include <cstring>

#include <sys/socket.h>

#include <arpa/inet.h>

#include <unistd.h>

#define SERVER\_IP "10.21.31.103"

#define PORT 30000

#define BUFFER\_SIZE 1024

struct udpMessage
{

unsigned char header[16];

unsigned char data[BUFFER\_SIZE];
};

int main() {

// Create a UDP socket

int client\_fd = socket(AF\_INET, SOCK\_DGRAM, 0);

if (client\_fd < 0) {

perror("socket creation failed");

return -1;
}

// Set server address

struct sockaddr\_in server\_addr;

server\_addr.sin\_family = AF\_INET;

server\_addr.sin\_port = htons(PORT);

if (inet\_pton(AF\_INET, SERVER\_IP, &server\_addr.sin\_addr) <= 0) {

perror("Invalid address/ Address not supported");

close(client\_fd);

return -1;
}

udpMessage message;

---

# Appendix 2: Robot Service Status Inquiry and Management Method

●

Query service availability status

sudo systemctl status XXX.service # XXX is the service name

●

Temporarily stop service

sudo systemctl stop XXX.service # XXX is the service name

●

Temporarily start service

sudo systemctl start XXX.service # XXX is the service name

●

Disable service (remove auto-start at boot)

sudo systemctl disable XXX.service # XXX is the service name

●

Enable service (auto-start at boot)

sudo systemctl enable XXX.service # XXX is the service name

[Notes] After each OTA update, the auto-start settings of all services will be reset to factory defaults. You will need to execute the `disable` command again to disable the corresponding services.

Outline

Software Development Guide

1 Inspection Communication Protocol

1.1 Protocol Overview

1.1.1 Protocol Hierarchies

1.1.2 Protocol Port Number

1.1.3 Interaction Mechanism

1.1.4 Application Protocol Data Unit

1.1.5 Protocol Header Structure

1.1.6 ASDU Structure

1.2 ASDU Message Set (Control Type)

1.2.1 Heartbeat

1.2.2 Usage Mode

1.2.3 Motion State

1.2.4 Gait Switching

1.2.5 Motion Control (Axis Command)

1.2.6 Flashlight

1.2.7 Custom Lighting Effects

1.2.8 Autonomous Charging

1.2.9 Set the Sleep Mode and Settings

1.2.10 GPS Time Synchronization

1.2.11 External Time Synchronization

1.3 ASDU Message Set (Status Type)

1.3.1 Obtain Real-time State

1.3.1.1 Basic Status Report

1.3.1.2 Motion Control Status Report

1.3.1.3 Device State Report

1.3.2 Obtain Abnormal Status

1.3.3 Query the Sleep Mode and Settings Information

1.4 ASDU Message Set (Inspection Type)

1.4.1 Location Initialization and Reset

1.4.2 Obtain location information in the map coordinate system

1.4.3 Obtain perception software status information in navigation

1.4.4 Issue Navigation Task

1.4.5 Cancel Navigation Task

1.4.6 Query the Execution State of Navigation Task

1.4.7 Navigation Abnormal Status Notifications

1.5 ASDU Message Set (General Protocol Interface Call Status Response)

2 ROS2 Topics

2.1 Topics of Sensor Driver

2.2 Motion-related Topics

2.2.1 Motion State Switching

2.2.2 Gait Switching

2.2.3 Obtain Basic Motion State and Gait

2.3 Velocity-related Topics

2.3.1 Issue velocity commands for navigation planning

2.4 Autonomous Charging-related Topics

Appendix 1: UDP Sample Code

Appendix 2: Robot Service Status Inquiry and Management Method
